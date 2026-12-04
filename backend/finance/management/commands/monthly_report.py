from django.core.management.base import BaseCommand, CommandError
from finance import delivery, providers, services
from finance.models import Notification, User


class Command(BaseCommand):
    help = "Preview real monthly stats for explicit recipients. Sending requires --send --confirm."

    def add_arguments(self, parser):
        parser.add_argument("--recipient", required=True, action="append")
        parser.add_argument("--month", required=True)
        parser.add_argument("--limit", type=int, default=1)
        parser.add_argument("--print-html", action="store_true")
        parser.add_argument("--send", action="store_true")
        parser.add_argument("--dry-run", action="store_true")
        parser.add_argument("--confirm", action="store_true")

    def handle(self, *args, **opts):
        if not 1 <= len(opts["recipient"]) <= opts["limit"] <= 100:
            raise CommandError("Provide explicit recipients within a limit of 1–100.")
        if opts["send"] and (not opts["confirm"] or opts["dry_run"]):
            raise CommandError("Sending requires --confirm and cannot use --dry-run.")
        if opts["send"]:
            providers.require("email")
        users = []
        for email in set(opts["recipient"]):
            try:
                users.append(User.objects.get(email=email.casefold(), is_active=True))
            except User.DoesNotExist:
                raise CommandError("An explicit recipient is unavailable.") from None
        for user in users:
            payload = services.monthly(user, opts["month"])
            if opts["send"]:
                row, _ = Notification.objects.get_or_create(
                    user=user,
                    period=payload["month"],
                    kind="report",
                    defaults={"payload": payload, "delivery": "queued"},
                )
                Notification.objects.filter(pk=row.pk, delivery="local").update(
                    delivery="queued"
                )
                delivery.deliver(row.pk)
            else:
                _, html, plain = delivery.render("report", payload["month"], payload)
                self.stdout.write(html if opts["print_html"] else plain)
