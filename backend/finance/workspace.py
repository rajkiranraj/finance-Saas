import json

from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from . import services
from .api import FinanceView, Input, Money, account_list, tx_json, validate
from .models import Account, Budget, Notification, Payment, ReceiptUsage, SavingsGoal, Subscription, SubscriptionReceipt, Transaction
from .values import rupees


class GoalInput(Input):
    name = serializers.CharField(max_length=100)
    accountId = serializers.UUIDField()
    target = Money()
    targetDate = serializers.DateField(required=False, allow_null=True)
    archived = serializers.BooleanField(required=False)


def goal_json(goal):
    return {
        "id": goal.pk, "name": goal.name, "accountId": goal.account_id,
        "accountName": goal.account.name, "target": rupees(goal.target),
        "saved": rupees(max(0, goal.account.balance)), "targetDate": goal.target_date,
        "archived": goal.archived,
    }


class Goals(FinanceView):
    def get(self, request):
        rows = SavingsGoal.objects.filter(user=request.user).select_related("account").order_by("archived", "created_at", "id")
        return Response([goal_json(goal) for goal in rows])

    def post(self, request):
        return Response(save_goal(request.user, validate(GoalInput, request.data)), status=201)


class GoalDetail(FinanceView):
    def patch(self, request, pk):
        return Response(save_goal(request.user, validate(GoalInput, request.data, partial=True), pk))


@transaction.atomic
def save_goal(user, values, pk=None):
    services.lock_user(user)
    goal = get_object_or_404(SavingsGoal, user=user, pk=pk) if pk else SavingsGoal(user=user)
    if "accountId" in values:
        goal.account = services.owned_account(user, values["accountId"])
    for field, attr in {"name": "name", "target": "target", "targetDate": "target_date", "archived": "archived"}.items():
        if field in values:
            setattr(goal, attr, values[field])
    if not goal.archived and SavingsGoal.objects.filter(account_id=goal.account_id, archived=False).exclude(pk=goal.pk).exists():
        raise ValidationError("This account already has an active savings goal.")
    goal.updated_at = timezone.now()
    goal.save()
    return goal_json(goal)


def workspace_export(user):
    from .preferences import preference_json, rule_json, rule_rows
    sections = {
        "categoryRules": (rule_json(rule) for rule in rule_rows(user).iterator()),
        "notificationPreferences": [preference_json(user)],
        "accounts": account_list(user),
        "accountOpeningBalances": (
            {"accountId": pk, "opening": rupees(opening)}
            for pk, opening in Account.objects.filter(user=user).values_list("pk", "opening").iterator()
        ),
        "transactions": (
            tx_json(row) for row in Transaction.objects.filter(user=user).order_by("date", "id").iterator()
        ),
        "budgets": (
            {"amount": rupees(row.amount), "lastAlert": row.last_alert}
            for row in Budget.objects.filter(user=user)
        ),
        "goals": (
            goal_json(row) for row in SavingsGoal.objects.filter(user=user).select_related("account").iterator()
        ),
        "notifications": Notification.objects.filter(user=user).values("kind", "period", "payload", "delivery", "created_at").iterator(),
        "oneTimePayments": (
            {"plan": row.plan, "amount": rupees(row.amount), "state": row.state, "date": row.created_at}
            for row in Payment.objects.filter(user=user).iterator()
        ),
        "subscriptions": Subscription.objects.filter(user=user).values("plan", "state", "paid_until", "renewal_at").iterator(),
        "subscriptionReceipts": (
            {"id": row.provider_id, "amount": rupees(row.amount), "chargedAt": row.charged_at}
            for row in SubscriptionReceipt.objects.filter(subscription__user=user).iterator()
        ),
        "receiptUsage": ReceiptUsage.objects.filter(user=user).values("period", "count").iterator(),
    }
    encoder = DjangoJSONEncoder(ensure_ascii=False)
    yield '{"version":1,"currency":"INR","exportedAt":' + encoder.encode(timezone.now())
    yield ',"profile":' + encoder.encode({"name": user.name, "email": user.email})
    for label, rows in sections.items():
        yield "," + encoder.encode(label) + ":["
        for index, row in enumerate(rows):
            yield ("," if index else "") + encoder.encode(row)
        yield "]"
    yield "}"


class DataExport(FinanceView):
    def get(self, request):
        response = StreamingHttpResponse(workspace_export(request.user), content_type="application/json")
        response["Content-Disposition"] = 'attachment; filename="welthiq-workspace.json"'
        return response
