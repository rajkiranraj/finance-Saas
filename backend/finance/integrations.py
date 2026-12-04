import hashlib
import hmac
import json
import os
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from . import providers
from .api import FinanceView
from .models import Payment, WebhookEvent


class Scan(FinanceView):
    parser_classes = [MultiPartParser]
    throttle_scope = "scan"

    def post(self, request):
        providers.require("receiptScanning")
        from .billing import release_scan, reserve_scan
        reservation = reserve_scan(request.user)
        try:
            result = providers.scan(request.FILES.get("file"))
        except Exception:
            release_scan(reservation)
            raise
        return Response(result)


class Link(FinanceView):
    throttle_scope = "payment"

    def post(self, request):
        providers.require("payments")
        if not isinstance(request.data, dict):
            raise ValidationError("Send a payment plan as an object.")
        plan = request.data.get("planId")
        if not isinstance(plan, str) or plan not in providers.PRICES:
            raise ValidationError("Select a valid plan.")
        payment = Payment.objects.create(
            user=request.user, plan=plan, amount=providers.PRICES[plan]
        )
        try:
            payment.provider_id, payment.url = providers.payment_link(payment)
        except providers.ProviderError:
            payment.state = "unconfirmed"
            payment.save(update_fields=["state"])
            raise
        payment.state = "created"
        payment.save(update_fields=["provider_id", "url", "state"])
        return Response({"url": payment.url})


class Webhook(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @transaction.atomic
    def post(self, request):
        secret = os.getenv("RAZORPAY_WEBHOOK_SECRET")
        if settings.APP_MODE != "cloud" or not secret:
            raise providers.Unavailable()
        signature = hmac.new(secret.encode(), request.body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(
            signature.encode(), request.headers.get("X-Razorpay-Signature", "").encode()
        ):
            return Response(
                {"code": "invalid_signature", "message": "Invalid signature."},
                status=403,
            )
        try:
            data = json.loads(request.body)
            if data["event"] != "payment_link.paid":
                return Response(status=204)
            link = data["payload"]["payment_link"]["entity"]
            provider_payment = data["payload"]["payment"]["entity"]
            payment = Payment.objects.select_for_update().get(provider_id=link["id"])
            if (
                link["reference_id"] != str(payment.pk)
                or link["currency"] != "INR"
                or link["amount"] != payment.amount
                or link["amount_paid"] != payment.amount
                or link["status"] != "paid"
                or provider_payment["currency"] != "INR"
                or provider_payment["amount"] != payment.amount
                or provider_payment["status"] != "captured"
            ):
                raise ValueError
        except (Payment.DoesNotExist, KeyError, ValueError, TypeError):
            raise ValidationError("Payment event does not match a known link.")
        key = hashlib.sha256(request.body).hexdigest()
        WebhookEvent.objects.get_or_create(key=key, defaults={"payment": payment})
        payment.state = "paid"
        payment.updated_at = timezone.now()
        payment.save(update_fields=["state", "updated_at"])
        return Response(status=204)
