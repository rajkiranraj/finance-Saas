import hashlib
import hmac
import json
import os
import re
import uuid
from datetime import datetime, UTC

import requests
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from . import providers, services
from .api import FinanceView
from .models import ReceiptUsage, Subscription, SubscriptionReceipt
from .values import rupees

LIMITS = {"free": 3, "basic": 25, "pro": 100, "max": 300}
EVENTS = {"authenticated", "activated", "charged", "completed", "updated", "pending", "halted", "cancelled", "paused", "resumed"}
TERMINAL = {"cancelled", "completed", "expired"}
SUB_ID = r"sub_[A-Za-z0-9]+"
CHECKOUT = r"https://(?:rzp\.io|rzp\.co|razorpay\.com)/[A-Za-z0-9/_-]+"


def plan_ids():
    return {plan: os.getenv("RAZORPAY_PLAN_" + plan.upper(), "") for plan in providers.PRICES}


def webhook_secret():
    return os.getenv("RAZORPAY_SUBSCRIPTION_WEBHOOK_SECRET") or os.getenv("RAZORPAY_WEBHOOK_SECRET")


def plans_configured():
    ids = tuple(plan_ids().values())
    return len(set(ids)) == len(ids) and all(re.fullmatch(r"plan_[A-Za-z0-9]+", value) for value in ids)


def enabled():
    return settings.APP_MODE == "cloud" and plans_configured() and bool(webhook_secret()) and all(
        os.getenv(key) for key in ("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET")
    )


def provider(method, path, payload=None):
    try:
        response = requests.request(
            method, "https://api.razorpay.com/v1/" + path,
            auth=(os.environ["RAZORPAY_KEY_ID"], os.environ["RAZORPAY_KEY_SECRET"]),
            json=payload, timeout=(4, 15), allow_redirects=False,
        )
        if response.status_code in (400, 422):
            raise ValidationError("Razorpay declined this billing change. The existing plan remains in effect.")
        response.raise_for_status()
        data = response.json()
        if not 200 <= response.status_code < 300 or not isinstance(data, dict):
            raise ValueError
        return data
    except (requests.RequestException, ValueError):
        raise providers.ProviderError("Razorpay could not confirm the billing request. Refresh billing before retrying.") from None


def verify_plan(plan):
    product = provider("GET", "plans/" + plan_ids()[plan])
    item = product.get("item")
    if (
        product.get("period") != "monthly" or product.get("interval") != 1
        or not isinstance(item, dict) or item.get("amount") != providers.PRICES[plan]
        or item.get("currency") != "INR"
    ):
        raise ValidationError("Configured Razorpay plan does not match the published monthly price.")


def timestamp(value):
    if not value:
        return None
    if type(value) is not int or value < 0:
        raise ValueError
    return datetime.fromtimestamp(value, UTC)


def plan_access(subscription):
    if subscription and subscription.paid_until and subscription.paid_until > timezone.now():
        return subscription.plan
    return "free"


def period():
    return timezone.localdate().strftime("%Y-%m")


@transaction.atomic
def reserve_scan(user):
    if not enabled():
        return None
    services.lock_user(user)
    sub = Subscription.objects.filter(user=user).first()
    usage, _ = ReceiptUsage.objects.get_or_create(user=user, period=period())
    if usage.count >= LIMITS[plan_access(sub)]:
        raise PermissionDenied("Monthly receipt scan limit reached. Manage your plan in Billing.")
    usage.count += 1
    usage.save(update_fields=["count"])
    return usage.pk


def release_scan(pk):
    if pk is not None:
        from django.db.models import F
        ReceiptUsage.objects.filter(pk=pk, count__gt=0).update(count=F("count") - 1)


class Billing(FinanceView):
    throttle_scope = "payment"

    def get(self, request):
        sub = Subscription.objects.filter(user=request.user).first()
        access = plan_access(sub)
        usage = ReceiptUsage.objects.filter(user=request.user, period=period()).first()
        return Response({
            "enabled": enabled(), "plan": access,
            "subscription": {
                "plan": sub.plan, "state": sub.state, "renewalAt": sub.renewal_at,
                "paidUntil": sub.paid_until, "pendingPlan": sub.pending_plan,
                "cancelPending": sub.cancel_pending, "changeInProgress": sub.change_in_progress, "checkoutUrl": sub.checkout_url if sub.state == "created" else "",
            } if sub else None,
            "usage": {"period": period(), "scans": usage.count if usage else 0, "limit": LIMITS[access] if enabled() else None},
            "plans": [{"id": key, "amount": rupees(amount), "scans": LIMITS[key]} for key, amount in providers.PRICES.items()],
            "receipts": [
                {"id": r.provider_id, "amount": rupees(r.amount), "date": r.charged_at}
                for r in (sub.subscriptionreceipt_set.order_by("-charged_at")[:50] if sub else [])
            ],
        })

    def post(self, request):
        if not enabled():
            raise providers.Unavailable("Recurring billing is unavailable on this installation.")
        if not isinstance(request.data, dict):
            raise ValidationError("Send a billing action as an object.")
        action, plan = request.data.get("action"), request.data.get("plan")
        if action in ("subscribe", "change") and (not isinstance(plan, str) or plan not in providers.PRICES):
            raise ValidationError("Choose an available plan.")
        if action not in ("subscribe", "change", "cancel"):
            raise ValidationError("Choose a billing action.")
        user = request.user
        with transaction.atomic():
            services.lock_user(user)
            sub = Subscription.objects.filter(user=user).first()
            if action == "subscribe":
                if sub and sub.state == "created" and sub.checkout_url:
                    if sub.plan != plan:
                        raise ValidationError("Cancel the existing checkout before choosing a different plan.")
                    return Response({"url": sub.checkout_url})
                if sub and (sub.state not in TERMINAL or plan_access(sub) != "free"):
                    raise ValidationError("Manage the existing subscription before starting another checkout.")
                if sub:
                    sub.provider_id = None
                    sub.checkout_reference = uuid.uuid4()
                    sub.state, sub.plan, sub.checkout_url = "creating", plan, ""
                    sub.event_at, sub.paid_until, sub.renewal_at = 0, None, None
                    sub.pending_plan, sub.cancel_pending, sub.change_in_progress = "", False, False
                    sub.save()
                else:
                    sub = Subscription.objects.create(user=user, plan=plan)
            elif not sub or not sub.provider_id or sub.state in TERMINAL:
                raise ValidationError("There is no subscription to manage.")
            elif sub.change_in_progress:
                raise ValidationError("Another billing change is awaiting confirmation. Contact support if it persists.")
            elif action == "cancel" and sub.cancel_pending:
                return Response({"ok": True})
            elif action == "change" and (sub.state != "active" or sub.cancel_pending or sub.pending_plan or sub.plan == plan):
                raise ValidationError("This plan cannot be changed in its current state.")
            if action != "subscribe":
                sub.change_in_progress = True
                sub.save(update_fields=["change_in_progress"])

        if action == "subscribe":
            creating = Subscription.objects.filter(pk=sub.pk, state="creating", checkout_reference=sub.checkout_reference)
            try:
                verify_plan(plan)
            except (ValidationError, providers.ProviderError):
                # No subscription request was sent, so the user can safely retry.
                creating.update(state="expired")
                raise
            try:
                result = provider("POST", "subscriptions", {
                    "plan_id": plan_ids()[plan], "quantity": 1, "total_count": 12,
                    "customer_notify": os.environ["RAZORPAY_KEY_ID"].startswith("rzp_live_"),
                    "notes": {"welth_subscription": str(sub.checkout_reference)},
                })
            except ValidationError:
                creating.update(state="expired")
                raise
            if not re.fullmatch(SUB_ID, str(result.get("id"))) or not re.fullmatch(CHECKOUT, str(result.get("short_url"))):
                raise providers.ProviderError("Checkout is unconfirmed. Contact support before starting another subscription.")
            creating.update(
                provider_id=result["id"], state="created", checkout_url=result["short_url"],
            )
            return Response({"url": result["short_url"]}, status=201)

        path = "subscriptions/" + sub.provider_id
        current = Subscription.objects.filter(pk=sub.pk, provider_id=sub.provider_id)
        try:
            if action == "cancel":
                at_end = sub.state in ("active", "pending", "halted")
                result = provider("POST", path + "/cancel", {"cancel_at_cycle_end": at_end})
                if result.get("id") != sub.provider_id:
                    raise providers.ProviderError()
                current.exclude(state__in=TERMINAL).update(
                    **({"state": "cancelled", "pending_plan": "", "renewal_at": None} if result.get("status") == "cancelled" else {"cancel_pending": True})
                )
            else:
                result = provider("PATCH", path, {"plan_id": plan_ids()[plan], "schedule_change_at": "cycle_end"})
                if result.get("id") != sub.provider_id:
                    raise providers.ProviderError()
                current.exclude(plan=plan).filter(state="active", cancel_pending=False).update(pending_plan=plan)
        except ValidationError:
            current.update(change_in_progress=False)
            raise
        current.update(change_in_progress=False)
        return Response({"ok": True})


class BillingWebhook(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @transaction.atomic
    def post(self, request):
        if not enabled():
            raise providers.Unavailable()
        expected = hmac.new(webhook_secret().encode(), request.body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected.encode(), request.headers.get("X-Razorpay-Signature", "").encode()):
            return Response(status=403)
        try:
            event = json.loads(request.body)
            if event["event"] not in {"subscription." + item for item in EVENTS}:
                return Response(status=204)
            data = event["payload"]
            entity = data["subscription"]["entity"]
            if not re.fullmatch(SUB_ID, entity["id"]):
                raise ValueError
            sub = Subscription.objects.select_for_update().filter(provider_id=entity["id"]).first()
            if sub is None and isinstance(entity.get("notes"), dict):
                reference = entity["notes"].get("welth_subscription", "")
                if isinstance(reference, str) and re.fullmatch(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}", reference):
                    sub = Subscription.objects.select_for_update().filter(checkout_reference=reference, state="creating", provider_id__isnull=True).first()
                    if sub is not None:
                        if entity["plan_id"] != plan_ids()[sub.plan]:
                            raise ValueError
                        sub.provider_id = entity["id"]
                        short_url = entity.get("short_url")
                        if isinstance(short_url, str) and re.fullmatch(CHECKOUT, short_url):
                            sub.checkout_url = short_url
            if sub is None:
                return Response(status=204)
            plan = next((key for key, value in plan_ids().items() if entity["plan_id"] == value), None)
            if plan is None:
                raise ValueError
            status, happened = entity["status"], event["created_at"]
            if type(happened) is not int or happened <= 0 or status not in {"active", "created", "authenticated", "pending", "halted", "paused", *TERMINAL}:
                raise ValueError
            renewal = timestamp(entity.get("charge_at"))
            if event["event"] == "subscription.charged":
                payment = data["payment"]["entity"]
                until = timestamp(entity.get("current_end"))
                if payment["status"] != "captured" or payment["currency"] != "INR" or payment["amount"] != providers.PRICES[plan] or not re.fullmatch(r"pay_[A-Za-z0-9]+", payment["id"]) or not until:
                    raise ValueError
                receipt, created = SubscriptionReceipt.objects.get_or_create(
                    provider_id=payment["id"], defaults={
                        "subscription": sub, "amount": payment["amount"], "charged_at": timestamp(happened)
                    },
                )
                if receipt.subscription_id != sub.pk:
                    raise ValueError
                if created and (not sub.paid_until or until > sub.paid_until):
                    sub.paid_until, sub.plan = until, plan
            # Deliveries can arrive out of order, including within the same second.
            newer = happened > sub.event_at or (
                happened == sub.event_at and (status in TERMINAL or sub.state in {"creating", "created", "authenticated"})
            )
            if newer and (sub.state not in TERMINAL or status in TERMINAL):
                sub.state, sub.renewal_at, sub.event_at = status, renewal, happened
                if event["event"] == "subscription.updated":
                    sub.change_in_progress = False
                if sub.pending_plan == sub.plan or status in TERMINAL:
                    sub.pending_plan = ""
                if status in TERMINAL:
                    sub.cancel_pending, sub.change_in_progress, sub.renewal_at = False, False, None
            sub.save()
        except (KeyError, ValueError, TypeError, OverflowError, OSError):
            raise ValidationError("Invalid subscription event.") from None
        return Response(status=204)
