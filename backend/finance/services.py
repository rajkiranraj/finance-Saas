from collections import Counter
from datetime import timedelta
from django.db import transaction
from django.db.models import F, Sum
from django.db.models.functions import TruncMonth
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .models import Account, Budget, Transaction, User
from .values import CATEGORIES, LIMIT, advance, month_window, rupees


def lock_user(user):
    User.objects.select_for_update().only("pk").get(pk=user.pk)


def owned_account(user, pk):
    return get_object_or_404(Account, user=user, pk=pk)


@transaction.atomic
def create_account(user, values):
    lock_user(user)
    accounts = Account.objects.filter(user=user)
    default = values.get("isDefault", False) or not accounts.exists()
    if default:
        accounts.filter(is_default=True).update(
            is_default=False, updated_at=timezone.now()
        )
    return Account.objects.create(
        user=user,
        name=values["name"],
        type=values["type"],
        opening=values["balance"],
        balance=values["balance"],
        is_default=default,
    )


@transaction.atomic
def set_default(user, pk):
    lock_user(user)
    account = owned_account(user, pk)
    Account.objects.filter(user=user, is_default=True).exclude(pk=pk).update(
        is_default=False, updated_at=timezone.now()
    )
    account.is_default = True
    account.updated_at = timezone.now()
    account.save(update_fields=["is_default", "updated_at"])
    return account


def effect(row):
    return row.amount if row.type == "INCOME" else -row.amount


def adjust(user, deltas):
    for pk, delta in sorted(deltas.items()):
        if delta and not Account.objects.filter(
            pk=pk, user=user, balance__gte=-LIMIT - delta, balance__lte=LIMIT - delta
        ).update(balance=F("balance") + delta, updated_at=timezone.now()):
            raise ValidationError(
                "Invalid account or resulting balance exceeds supported range."
            )


@transaction.atomic
def save_transaction(user, values, pk=None):
    lock_user(user)
    row = (
        get_object_or_404(Transaction, pk=pk, user=user)
        if pk
        else Transaction(user=user)
    )
    changes = Counter()
    if pk:
        changes[row.account_id] -= effect(row)
    old_schedule = (row.date, row.is_recurring, row.interval)
    old_category = (row.type, row.category)
    if "accountId" in values:
        row.account = owned_account(user, values["accountId"])
    mapping = {"isRecurring": "is_recurring", "recurringInterval": "interval"}
    for key, value in values.items():
        if key != "accountId":
            setattr(row, mapping.get(key, key), value)
    if row.category not in CATEGORIES[row.type] and (
        not pk or old_category != (row.type, row.category)
    ):
        raise ValidationError(
            {"category": "Choose a category matching the transaction type."}
        )
    if not row.is_recurring:
        row.interval = None
    if row.is_recurring and not row.interval:
        raise ValidationError({"recurringInterval": "Select a recurring interval."})
    if not pk or old_schedule != (row.date, row.is_recurring, row.interval):
        try:
            row.next_due = (
                advance(row.date, row.interval, row.date) if row.is_recurring else None
            )
        except (OverflowError, ValueError):
            raise ValidationError(
                {"date": "Recurring date exceeds the calendar range."}
            ) from None
        # An edit may move the anchor backward. Do not recreate processed occurrences.
        if row.next_due and row.last_processed and row.next_due <= row.last_processed:
            raise ValidationError(
                "Choose a schedule after the last processed occurrence."
            )
        row.schedule_review = False
    changes[row.account_id] += effect(row)
    adjust(user, changes)
    row.updated_at = timezone.now()
    row.save()
    return row


@transaction.atomic
def delete_transactions(user, ids):
    lock_user(user)
    ids = set(ids)
    rows = list(Transaction.objects.filter(user=user, pk__in=ids))
    if len(rows) != len(ids):
        from django.http import Http404

        raise Http404
    changes = Counter()
    for row in rows:
        changes[row.account_id] -= effect(row)
    adjust(user, changes)
    Transaction.objects.filter(user=user, pk__in=ids).delete()
    return len(rows)


def monthly(user, month=None, account=None):
    start, end = month_window(month)
    rows = Transaction.objects.filter(user=user, date__gte=start, date__lt=end)
    if account:
        rows = rows.filter(account=account)
    totals, categories, count = Counter(), Counter(), 0
    for kind, category, amount in rows.values_list(
        "type", "category", "amount"
    ).iterator():
        totals[kind] += amount
        count += 1
        if kind == "EXPENSE":
            categories[category] += amount
    return {
        "month": start.strftime("%Y-%m"),
        "totalIncome": rupees(totals["INCOME"]),
        "totalExpenses": rupees(totals["EXPENSE"]),
        "net": rupees(totals["INCOME"] - totals["EXPENSE"]),
        "transactionCount": count,
        "categories": {key: rupees(n) for key, n in categories.items()},
    }



def recent_cash_flow(user):
    start, end = month_window()
    months = [start]
    for _ in range(5):
        previous = months[-1].date().replace(day=1) - timedelta(days=1)
        months.append(month_window(previous.strftime("%Y-%m"))[0])
    rows = (
        Transaction.objects.filter(user=user, date__gte=months[-1], date__lt=end)
        .annotate(period=TruncMonth("date"))
        .values("period", "type")
        .annotate(total=Sum("amount"))
        .order_by()
    )
    totals = {(row["period"].strftime("%Y-%m"), row["type"]): row["total"] for row in rows}
    return [
        {
            "month": key,
            "income": rupees(totals.get((key, "INCOME"), 0)),
            "expenses": rupees(totals.get((key, "EXPENSE"), 0)),
        }
        for key in (month.strftime("%Y-%m") for month in reversed(months))
    ]

def budget_summary(user, account=None):
    account = account or Account.objects.filter(user=user, is_default=True).first()
    budget = Budget.objects.filter(user=user).first()
    return {
        "budget": {"id": str(budget.id), "amount": rupees(budget.amount)}
        if budget
        else None,
        "currentExpenses": monthly(user, account=account)["totalExpenses"]
        if account
        else "0.00",
    }
