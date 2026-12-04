import hmac
import os
from datetime import timedelta

from django.db import DatabaseError
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.http import require_GET


@require_GET
def scheduler(request):
    secret = os.getenv("OPS_MONITOR_TOKEN", "")
    if not secret or not hmac.compare_digest(
        request.headers.get("Authorization", "").encode(), ("Bearer " + secret).encode()
    ):
        return JsonResponse({"healthy": False}, status=404)

    from finance.models import SchedulerHealth

    try:
        jobs = {row.name: row for row in SchedulerHealth.objects.all()}
    except DatabaseError:
        return JsonResponse({"healthy": False}, status=503)
    cutoff = timezone.now() - timedelta(minutes=5)
    expected = ("recurring", "report", "alert", "delivery")
    status = {name: bool(name in jobs and jobs[name].healthy and jobs[name].heartbeat >= cutoff) for name in expected}
    healthy = all(status.values())
    return JsonResponse({"healthy": healthy, "jobs": status}, status=200 if healthy else 503)
