import os

from django.conf import settings
from django.db import connection, DatabaseError, OperationalError
from django.http import JsonResponse
from django.views.decorators.http import require_GET
from rest_framework.views import exception_handler


def groq_keys():
    values = [os.getenv("GROQ_API_KEY", ""), *os.getenv("GROQ_API_KEYS", "").split(",")]
    return tuple(dict.fromkeys(key.strip() for key in values if key.strip()))[:5]


def capabilities():
    def enabled(*keys):
        return settings.APP_MODE == "cloud" and all(os.getenv(key) for key in keys)

    receipt_provider = "groq" if groq_keys() else "gemini" if enabled("GEMINI_API_KEY") else None
    return {
        "mode": settings.APP_MODE,
        "receiptScanning": receipt_provider is not None,
        "receiptProvider": receipt_provider,
        "aiInsights": enabled("GEMINI_API_KEY"),
        "email": enabled("RESEND_API_KEY", "EMAIL_FROM"),
        "payments": enabled("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"),
        "timeZone": settings.TIME_ZONE,
    }


@require_GET
def ready(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1 FROM finance_user LIMIT 1")
    except DatabaseError:
        return JsonResponse({"ready": False}, status=503)
    return JsonResponse({"ready": True})


class PrivateResponses:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        response["Cache-Control"] = "private, no-store"
        return response


def errors(exc, context):
    if (
        isinstance(exc, OperationalError)
        and connection.vendor == "sqlite"
        and "locked" in str(exc).lower()
    ):
        from rest_framework.response import Response

        return Response(
            {"code": "busy", "message": "The local database is busy. Try again."},
            status=503,
            headers={"Retry-After": "2"},
        )
    response = exception_handler(exc, context)
    if response is not None:
        fields = response.data
        detail = fields.get("detail") if isinstance(fields, dict) else None
        response.data = {
            "code": getattr(detail, "code", "invalid"),
            "message": str(detail or "Check the submitted fields."),
            "fields": fields,
        }
    return response


def csrf_failed(request, reason=""):
    return JsonResponse(
        {"code": "csrf_failed", "message": "Refresh the page and try again."},
        status=403,
    )
