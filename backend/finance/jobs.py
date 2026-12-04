from datetime import timedelta
import logging
from rest_framework.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from . import services
from .delivery import automatic_email, email_allowed
from .models import Account, Budget, Notification, Occurrence, Transaction, User
from .values import advance, month_window, rupees


def due(now, user_id=None):
    rows = Transaction.objects.filter(
        is_recurring=True, status="COMPLETED", schedule_review=False, next_due__lte=now
    )
    return rows.filter(user_id=user_id) if user_id else rows


@transaction.atomic
def process_one(pk, user_id, now):
    user = User.objects.get(pk=user_id)
    services.lock_user(user)
    row = due(now, user_id).filter(pk=pk).first()
    if not row:
        return False
    scheduled = row.next_due
    record, created = Occurrence.objects.get_or_create(
        source_id=pk, scheduled=scheduled
    )
    if created:
        record.generated = services.save_transaction(
            user,
            {
                "accountId": row.account_id,
                "type": row.type,
                "amount": row.amount,
                "date": scheduled,
                "category": row.category,
                "description": row.description,
            },
        )
        record.save(update_fields=["generated"])
    row.next_due = advance(scheduled, row.interval, row.date)
    row.last_processed = scheduled
    row.updated_at = now
    row.save(update_fields=["next_due", "last_processed", "updated_at"])
    return created


def recurring(limit=100, user_id=None, dry_run=False, now=None):
    now = now or timezone.now()
    candidates = due(now, user_id).order_by("next_due", "id")
    processed = 0
    paused = 0
    if not dry_run:
        for _ in range(limit):
            item = candidates.values_list("pk", "user_id", "next_due").first()
            if not item:
                break
            pk, owner, scheduled = item
            try:
                processed += process_one(pk, owner, now)
            except (ValidationError, OverflowError):
                paused += candidates.filter(pk=pk, next_due=scheduled).update(
                    schedule_review=True
                )
                logging.warning("Recurring source %s requires review", pk)
    return {
        "processed": processed,
        "paused": paused,
        "dueTemplates": candidates.count(),
    }


@transaction.atomic
def period_event(user, kind, month, now):
    services.lock_user(user)
    if Notification.objects.filter(user=user, kind=kind, period=month).exists():
        return False
    if kind == "report":
        payload = services.monthly(user, month)
    else:
        budget = Budget.objects.filter(user=user).first()
        account = Account.objects.filter(user=user, is_default=True).first()
        if not budget or not account or budget.amount <= 0:
            return False
        if (
            budget.last_alert
            and timezone.localtime(budget.last_alert).strftime("%Y-%m") == month
        ):
            return False
        spent = services.monthly(user, month, account)["totalExpenses"]
        cents = int(spent.replace(".", ""))
        if cents * 100 < budget.amount * 80:
            return False
        payload = {
            "currentExpenses": spent,
            "budget": rupees(budget.amount),
            "accountId": str(account.id),
        }
        budget.last_alert = now
        budget.save(update_fields=["last_alert"])
    Notification.objects.create(
        user=user,
        kind=kind,
        period=month,
        payload=payload,
        delivery="queued" if automatic_email() and email_allowed(user.pk, kind) else "local",
    )
    return True


def events(kind, limit=100, user_id=None, dry_run=False, month=None, after=None):
    now = timezone.now()
    start, _ = month_window(month)
    if kind == "report" and month is None:
        start -= timedelta(days=1)
    period = start.strftime("%Y-%m")
    users = User.objects.filter(is_active=True).order_by("pk")
    if user_id:
        users = users.filter(pk=user_id)
    if after:
        users = users.filter(pk__gt=after)
    batch = list(users[: limit + 1])
    created = 0
    for user in batch[:limit]:
        with transaction.atomic():
            created += period_event(user, kind, period, now)
            if dry_run:
                transaction.set_rollback(True)
    return {
        "period": period,
        "events": created,
        "next": str(batch[limit - 1].pk) if len(batch) > limit else None,
    }
