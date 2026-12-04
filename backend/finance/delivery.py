import os
from datetime import timedelta
from django.db import transaction
from django.template.loader import render_to_string
from django.utils import timezone
from config.common import capabilities
from rest_framework.exceptions import APIException
from . import clerk, providers
from .models import Notification, NotificationPreference


def automatic_email():
    return capabilities()["email"] and os.getenv("SEND_SCHEDULED_EMAIL") == "1"



def email_allowed(user_id, kind):
    field = "report_email" if kind == "report" else "alert_email"
    return NotificationPreference.objects.filter(user_id=user_id).values_list(field, flat=True).first() is not False

def render(kind, period, payload):
    context = {
        "kind": kind,
        "period": period,
        "payload": payload,
        "subject": "Monthly financial report"
        if kind == "report"
        else "Monthly budget alert",
    }
    return (
        context["subject"],
        render_to_string("emails/notification.html", context),
        render_to_string("emails/notification.txt", context),
    )


def deliver(pk):
    providers.require("email")
    with transaction.atomic():
        event = (
            Notification.objects.select_for_update().select_related("user").get(pk=pk)
        )
        if event.delivery in ("sent", "local") or event.attempts >= 5:
            return False
        if (
            event.delivery == "sending"
            and event.updated_at > timezone.now() - timedelta(minutes=10)
        ):
            return False
        if not email_allowed(event.user_id, event.kind):
            event.delivery = "local"
            event.save(update_fields=["delivery"])
            return False
        event.delivery = "sending"
        event.attempts += 1
        event.updated_at = timezone.now()
        event.save(update_fields=["delivery", "attempts", "updated_at"])
    try:
        if (
            event.kind == "report"
            and capabilities()["aiInsights"]
            and "insights" not in event.payload
        ):
            try:
                event.payload["insights"] = providers.insights(event.payload)
            except providers.ProviderError:
                event.payload["insights"] = []
            event.save(update_fields=["payload"])
        subject, html, text = render(event.kind, event.period, event.payload)
        if not event.user.is_active or not event.user.clerk_id:
            raise providers.Unavailable("Recipient needs an active Clerk identity.")
        recipient = clerk.fetch_profile(event.user.clerk_id)["email"]
        if not email_allowed(event.user_id, event.kind):
            Notification.objects.filter(pk=pk, delivery="sending").update(delivery="local")
            return False
        ref = providers.send_email(
            recipient, subject, html, text, "notification-" + str(pk)
        )
    except APIException:
        Notification.objects.filter(pk=pk).update(
            delivery="failed", updated_at=timezone.now()
        )
        raise
    Notification.objects.filter(pk=pk).update(
        delivery="sent", provider_ref=ref, updated_at=timezone.now()
    )
    return True


def drain():
    from django.db.models import Q

    if not automatic_email():
        return
    rows = Notification.objects.filter(attempts__lt=5).filter(
        Q(delivery="queued")
        | Q(
            delivery__in=["failed", "sending"],
            updated_at__lt=timezone.now() - timedelta(minutes=10),
        )
    )
    for pk in rows.order_by("created_at").values_list("id", flat=True)[:50]:
        try:
            deliver(pk)
        except APIException:
            continue
