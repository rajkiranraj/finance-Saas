from functools import wraps

from django.contrib import admin
from django.http import (
    HttpResponseForbidden,
    HttpResponseNotAllowed,
    HttpResponseRedirect,
    JsonResponse,
)
from rest_framework.exceptions import APIException

from .clerk import ClerkAuthentication, owner_for, verified_subject
from .models import (
    Account,
    Budget,
    LegacyImport,
    Notification,
    Occurrence,
    Payment,
    Transaction,
    User,
)


class ClerkAuditSite(admin.AdminSite):
    site_header = "WelthIQ finance audit"
    site_url = "/profile"

    def login(self, request, extra_context=None):
        return HttpResponseRedirect("/sign-in")

    def get_urls(self):
        # Clerk owns all account management. Mount only the read-only audit views.
        omitted = {"password_change", "password_change_done", "logout"}
        return [
            route
            for route in super().get_urls()
            if getattr(route, "name", None) not in omitted
        ]

    def admin_view(self, view, cacheable=False):
        admin_view = super().admin_view(view, cacheable)

        @wraps(admin_view)
        def guarded(request, *args, **kwargs):
            if request.method not in {"GET", "HEAD"}:
                return HttpResponseNotAllowed(["GET", "HEAD"])
            try:
                token = request.COOKIES.get("__session")
                if request.headers.get("Authorization"):
                    user, _ = ClerkAuthentication().authenticate(request)
                elif token:
                    subject = verified_subject(token)
                    if not User.objects.filter(
                        clerk_id=subject, is_active=True, is_staff=True
                    ).exists():
                        return HttpResponseForbidden()
                    user = owner_for(subject)
                else:
                    return HttpResponseRedirect("/sign-in")
            except APIException as exc:
                return JsonResponse({"detail": str(exc.detail)}, status=exc.status_code)
            if not user.is_staff:
                return HttpResponseForbidden()
            request.user = user
            return admin_view(request, *args, **kwargs)

        return guarded


audit_site = ClerkAuditSite(name="admin")


@admin.register(
    User,
    Account,
    Budget,
    Transaction,
    Occurrence,
    Notification,
    Payment,
    LegacyImport,
    site=audit_site,
)
class AuditAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def get_exclude(self, request, obj=None):
        return ["password"] if self.model is User else []
