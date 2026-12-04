from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from . import services
from .api import FinanceView, Input, validate
from .delivery import automatic_email
from .models import CategoryRule, Kind, Notification, NotificationPreference
from .values import CATEGORIES


def rule_rows(user):
    return CategoryRule.objects.filter(user=user).order_by("-created_at", "id")


def rule_json(rule):
    return {key: getattr(rule, key) for key in ("id", "phrase", "type", "category", "enabled")}


class RuleInput(Input):
    phrase = serializers.CharField(max_length=100)
    type = serializers.ChoiceField(Kind.values)
    category = serializers.CharField(max_length=255)

    def validate_phrase(self, value):
        value = " ".join(value.casefold().split())
        if not 2 <= len(value) <= 100:
            raise ValidationError("Enter a phrase between 2 and 100 characters.")
        return value

    def validate(self, attrs):
        if attrs["category"] not in CATEGORIES[attrs["type"]]:
            raise ValidationError({"category": "Choose a category matching the transaction type."})
        return attrs


class Rules(FinanceView):
    def get(self, request):
        return Response([rule_json(rule) for rule in rule_rows(request.user)])

    @transaction.atomic
    def post(self, request):
        services.lock_user(request.user)
        fields = validate(RuleInput, request.data)
        rows = rule_rows(request.user)
        if rows.filter(type=fields["type"], phrase=fields["phrase"]).exists():
            raise ValidationError("A rule already uses this phrase and transaction type.")
        if rows.count() >= 100:
            raise ValidationError("You can save up to 100 category rules.")
        return Response(rule_json(CategoryRule.objects.create(user=request.user, **fields)), status=201)


class RuleUpdate(Input):
    enabled = serializers.BooleanField()


class RuleDetail(FinanceView):
    @transaction.atomic
    def patch(self, request, pk):
        services.lock_user(request.user)
        rule = get_object_or_404(rule_rows(request.user), pk=pk)
        rule.enabled = validate(RuleUpdate, request.data)["enabled"]
        rule.save(update_fields=["enabled"])
        return Response(rule_json(rule))


def preference_json(user):
    row = NotificationPreference.objects.filter(user=user).first()
    return {"reportEmail": row.report_email if row else True, "alertEmail": row.alert_email if row else True}


class PreferenceInput(Input):
    reportEmail = serializers.BooleanField()
    alertEmail = serializers.BooleanField()


class Preferences(FinanceView):
    def get(self, request):
        return Response({**preference_json(request.user), "emailAvailable": automatic_email()})

    @transaction.atomic
    def put(self, request):
        services.lock_user(request.user)
        values = validate(PreferenceInput, request.data)
        NotificationPreference.objects.update_or_create(user=request.user, defaults={
            "report_email": values["reportEmail"], "alert_email": values["alertEmail"],
        })
        disabled = [kind for kind, field in (("report", "reportEmail"), ("alert", "alertEmail")) if not values[field]]
        Notification.objects.filter(user=request.user, delivery__in=["queued", "failed"], kind__in=disabled).update(delivery="local")
        return Response({**values, "emailAvailable": automatic_email()})
