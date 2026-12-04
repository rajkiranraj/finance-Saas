import json
from uuid import UUID
from django.core.management.base import BaseCommand, CommandError
from finance import jobs


class JobCommand(BaseCommand):
    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")
        parser.add_argument("--limit", type=int, default=100)
        parser.add_argument("--user", type=UUID)
        if self.kind != "recurring":
            parser.add_argument("--after", type=UUID)
        if self.kind == "report":
            parser.add_argument("--month")

    def handle(self, *args, **opts):
        if not 1 <= opts["limit"] <= 1000:
            raise CommandError("Limit must be 1–1000.")
        params = dict(
            limit=opts["limit"], dry_run=opts["dry_run"], user_id=opts["user"]
        )
        if self.kind == "recurring":
            result = jobs.recurring(**params)
        else:
            result = jobs.events(
                self.kind, month=opts.get("month"), after=opts["after"], **params
            )
        self.stdout.write(json.dumps(result))
