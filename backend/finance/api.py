import csv
import re
from datetime import datetime, time, timedelta

from django.db import transaction
from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDay, TruncMonth
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from . import services
from .models import Account, AccountType, Budget, Interval, Kind, Transaction
from .values import CATEGORIES, paise, rupees


class Money(serializers.Field):
    def to_internal_value(self, value):
        return paise(value, positive=self.field_name != "balance")


class Input(serializers.Serializer):
    def to_internal_value(self, data):
        if not isinstance(data, dict) or set(data) - self.fields.keys():
            raise ValidationError({"fields": "Unknown input fields."})
        return super().to_internal_value(data)


class AccountInput(Input):
    name = serializers.CharField(max_length=255)
    type = serializers.ChoiceField(AccountType.values)
    balance = Money()
    isDefault = serializers.BooleanField(default=False)


class TxInput(Input):
    accountId = serializers.UUIDField()
    type = serializers.ChoiceField(Kind.values)
    amount = Money()
    date = serializers.DateTimeField()
    category = serializers.CharField(max_length=255)
    description = serializers.CharField(
        max_length=4000, required=False, allow_blank=True
    )
    isRecurring = serializers.BooleanField(default=False)
    recurringInterval = serializers.ChoiceField(
        Interval.values, required=False, allow_null=True
    )


class Filters(Input):
    accountId = serializers.UUIDField(required=False)
    type = serializers.ChoiceField(Kind.values, required=False)
    category = serializers.CharField(max_length=255, required=False)
    search = serializers.CharField(max_length=255, required=False)
    start = serializers.DateTimeField(required=False)
    end = serializers.DateTimeField(required=False)
    fromDate = serializers.DateField(required=False)
    throughDate = serializers.DateField(required=False)
    recurring = serializers.BooleanField(required=False)
    sort = serializers.ChoiceField(
        ["date", "-date", "amount", "-amount", "category", "-category"], default="-date"
    )
    page = serializers.IntegerField(min_value=1, max_value=10000000, default=1)
    pageSize = serializers.IntegerField(min_value=1, max_value=200, default=100)


def validate(cls, data, partial=False):
    form = cls(data=data, partial=partial)
    form.is_valid(raise_exception=True)
    return form.validated_data


def account_json(a):
    return {
        "id": a.id,
        "asOfDate": timezone.localdate(),
        "name": a.name,
        "type": a.type,
        "balance": rupees(a.balance),
        "isDefault": a.is_default,
        "createdAt": a.created_at,
        "updatedAt": a.updated_at,
        "_count": {
            "transactions": a.tx_count
            if hasattr(a, "tx_count")
            else a.transactions.count()
        },
    }


def tx_json(t):
    return {
        "id": t.id,
        "type": t.type,
        "amount": rupees(t.amount),
        "accountId": t.account_id,
        "date": t.date,
        "calendarDate": timezone.localtime(t.date).date(),
        "description": t.description,
        "category": t.category,
        "receiptUrl": t.receipt_url or None,
        "isRecurring": t.is_recurring,
        "recurringInterval": t.interval,
        "nextRecurringDate": t.next_due,
        "lastProcessed": t.last_processed,
        "status": t.status,
        "createdAt": t.created_at,
        "updatedAt": t.updated_at,
    }


def account_list(user):
    return [
        account_json(a)
        for a in Account.objects.filter(user=user)
        .annotate(tx_count=Count("transactions"))
        .order_by("created_at", "id")
    ]


class FinanceView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "finance"

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if (
            request.method in ("POST", "PATCH", "PUT")
            and request.content_type == "application/json"
            and not isinstance(request.data, dict)
        ):
            raise ValidationError("Expected a JSON object.")

    def get_throttles(self):
        return (
            []
            if self.request.method in ("GET", "HEAD", "OPTIONS")
            else super().get_throttles()
        )


class Accounts(FinanceView):
    def get(self, request):
        return Response(account_list(request.user))

    def post(self, request):
        return Response(
            account_json(
                services.create_account(
                    request.user, validate(AccountInput, request.data)
                )
            ),
            status=201,
        )


class AccountDetail(FinanceView):
    def get(self, request, pk):
        return Response(account_json(services.owned_account(request.user, pk)))


class Default(FinanceView):
    def post(self, request, pk):
        return Response(account_json(services.set_default(request.user, pk)))


def transaction_query(request):
    args = validate(Filters, request.query_params.dict())
    page, size, sort = args.pop("page"), args.pop("pageSize"), args.pop("sort")
    search = args.pop("search", "")
    first, last = args.pop("fromDate", None), args.pop("throughDate", None)
    if first and last and first > last:
        raise ValidationError({"throughDate": "End date must be on or after start date."})
    if first:
        start = timezone.make_aware(datetime.combine(first, time.min))
        args["start"] = max(args.get("start", start), start)
    if last and last.year == 9999:
        raise ValidationError({"throughDate": "Choose an end date before year 9999."})
    if last:
        end = timezone.make_aware(datetime.combine(last + timedelta(days=1), time.min))
        args["end"] = min(args.get("end", end), end)
    fields = {"start": "date__gte", "end": "date__lt", "accountId": "account_id", "recurring": "is_recurring"}
    if "accountId" in args:
        services.owned_account(request.user, args["accountId"])
    rows = Transaction.objects.filter(user=request.user, **{fields.get(key, key): value for key, value in args.items()})
    if search:
        rows = rows.filter(Q(description__icontains=search) | Q(category__icontains=search))
    return rows.order_by(sort, "id"), page, size


class Transactions(FinanceView):
    throttle_scope = "transactions"

    def get(self, request):
        rows, page, size = transaction_query(request)
        count = rows.count()
        page = min(page, max(1, (count + size - 1) // size))
        return Response({"count": count, "page": page, "results": [tx_json(t) for t in rows[(page - 1) * size : page * size]]})

    def post(self, request):
        return Response(
            tx_json(
                services.save_transaction(request.user, validate(TxInput, request.data))
            ),
            status=201,
        )


class TransactionCsv(FinanceView):
    def get(self, request):
        rows, _, _ = transaction_query(request)

        class Echo:
            def write(self, value):
                return value

        def safe(value):
            return "'" + value if re.match(r"\s*[=+@-]|[\t\r\n]", value) else value

        def lines():
            writer = csv.writer(Echo())
            yield "\ufeff" + writer.writerow(["Date", "Type", "Amount (INR)", "Category", "Description"])
            for row in rows.iterator():
                yield writer.writerow([timezone.localtime(row.date).date(), row.type, rupees(row.amount), safe(row.category), safe(row.description)])

        response = StreamingHttpResponse(lines(), content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="welthiq-transactions.csv"'
        return response


class AccountActivity(FinanceView):
    def get(self, request, pk):
        account = services.owned_account(request.user, pk)
        today = timezone.localdate()
        range_key = request.query_params.get("range", "1M")
        days = {"7D": 7, "1M": 30, "3M": 90, "6M": 180, "ALL": None}
        if range_key not in days:
            raise ValidationError("Choose a supported activity range.")
        rows = Transaction.objects.filter(account=account, user=request.user, date__lt=timezone.make_aware(datetime.combine(today + timedelta(days=1), time.min)))
        if days[range_key]:
            start = today - timedelta(days=days[range_key] - 1)
            rows = rows.filter(date__gte=timezone.make_aware(datetime.combine(start, time.min)))
        period = TruncMonth("date") if range_key == "ALL" else TruncDay("date")
        points = {}
        for row in rows.annotate(period=period).values("period", "type").annotate(total=Sum("amount")).order_by("period"):
            bucket = points.setdefault(row["period"].date().isoformat(), {"income": "0.00", "expense": "0.00"})
            bucket["income" if row["type"] == Kind.INCOME else "expense"] = rupees(row["total"])
        return Response([{"date": day, **point} for day, point in points.items()])


class TransactionDetail(FinanceView):
    def get(self, request, pk):
        return Response(
            tx_json(get_object_or_404(Transaction, user=request.user, pk=pk))
        )

    def patch(self, request, pk):
        return Response(
            tx_json(
                services.save_transaction(
                    request.user, validate(TxInput, request.data, True), pk
                )
            )
        )

    def delete(self, request, pk):
        services.delete_transactions(request.user, [pk])
        return Response(status=204)


class Bulk(FinanceView):
    def post(self, request):
        if not isinstance(request.data, dict) or set(request.data) != {"ids"}:
            raise ValidationError({"ids": "Provide a list of transaction IDs."})
        ids = serializers.ListField(
            child=serializers.UUIDField(), min_length=1, max_length=200
        ).run_validation(request.data["ids"])
        return Response({"deleted": services.delete_transactions(request.user, ids)})


class BudgetView(FinanceView):
    def get(self, request):
        account = None
        if "accountId" in request.query_params:
            pk = serializers.UUIDField().run_validation(
                request.query_params["accountId"]
            )
            account = services.owned_account(request.user, pk)
        return Response(services.budget_summary(request.user, account))

    @transaction.atomic
    def put(self, request):
        services.lock_user(request.user)
        Budget.objects.update_or_create(
            user=request.user,
            defaults={
                "amount": paise(request.data.get("amount"), True),
                "updated_at": timezone.now(),
            },
        )
        return self.get(request)


class Dashboard(FinanceView):
    def get(self, request):
        accounts = account_list(request.user)
        overview = {}
        for account in accounts:
            rows = Transaction.objects.filter(
                user=request.user, account_id=account["id"]
            ).order_by("-date", "id")[:5]
            overview[str(account["id"])] = {
                "recent": [tx_json(t) for t in rows],
                "categories": services.monthly(request.user, account=account["id"])[
                    "categories"
                ],
            }
        return Response(
            {
                "accounts": accounts,
                "overview": overview,
                **services.budget_summary(request.user),
                "monthly": services.monthly(request.user),
                "cashFlow": services.recent_cash_flow(request.user),
            }
        )


class Categories(FinanceView):
    def get(self, request):
        return Response(
            [
                {"id": key, "type": kind}
                for kind, keys in CATEGORIES.items()
                for key in keys
            ]
        )


class Monthly(FinanceView):
    def get(self, request):
        return Response(
            services.monthly(request.user, request.query_params.get("month"))
        )


class Notifications(FinanceView):
    def get(self, request):
        from .models import Notification

        rows = Notification.objects.filter(user=request.user).order_by("-created_at")
        return Response(
            list(rows.values("id", "kind", "period", "payload", "delivery")[:100])
        )
