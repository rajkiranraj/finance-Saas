from django.http import JsonResponse
from django.urls import path
from django.views.decorators.http import require_GET
from .common import capabilities, ready
from .monitoring import scheduler

urlpatterns = [
    path(
        "api/v1/health/live/", require_GET(lambda request: JsonResponse({"live": True}))
    ),
    path("api/v1/health/ready/", ready),
    path("api/v1/health/scheduler/", scheduler),
    path(
        "api/v1/capabilities/",
        require_GET(lambda request: JsonResponse(capabilities())),
    ),
]

from finance import auth

urlpatterns.append(path("api/v1/auth/me/", auth.Me.as_view()))

from finance import api

for route, view in {
    "accounts": api.Accounts,
    "accounts/<uuid:pk>": api.AccountDetail,
    "accounts/<uuid:pk>/activity": api.AccountActivity,
    "accounts/<uuid:pk>/set-default": api.Default,
    "transactions": api.Transactions,
    "transactions/export": api.TransactionCsv,
    "transactions/<uuid:pk>": api.TransactionDetail,
    "transactions/bulk-delete": api.Bulk,
    "budget": api.BudgetView,
    "dashboard": api.Dashboard,
    "categories": api.Categories,
}.items():
    urlpatterns.append(path(f"api/v1/{route}/", view.as_view()))
urlpatterns += [
    path("api/v1/reports/monthly/", api.Monthly.as_view()),
    path("api/v1/notifications/", api.Notifications.as_view()),
]
from finance import billing, integrations, preferences, workspace
from finance.import_csv import CsvImport

urlpatterns += [
    path("api/v1/category-rules/", preferences.Rules.as_view()),
    path("api/v1/category-rules/<uuid:pk>/", preferences.RuleDetail.as_view()),
    path("api/v1/preferences/", preferences.Preferences.as_view()),
    path("api/v1/goals/", workspace.Goals.as_view()),
    path("api/v1/goals/<uuid:pk>/", workspace.GoalDetail.as_view()),
    path("api/v1/data-export/", workspace.DataExport.as_view()),
    path("api/v1/billing/", billing.Billing.as_view()),
    path("api/v1/billing/webhook/", billing.BillingWebhook.as_view()),
    path("api/v1/transactions/import-csv/", CsvImport.as_view()),
    path("api/v1/receipts/scan/", integrations.Scan.as_view()),
    path("api/v1/payments/payment-link/", integrations.Link.as_view()),
    path("api/v1/payments/webhook/", integrations.Webhook.as_view()),
]

from django.conf import settings

if settings.ENABLE_ADMIN:
    from finance.admin import audit_site

    urlpatterns.append(path("api/v1/admin/", audit_site.urls))
