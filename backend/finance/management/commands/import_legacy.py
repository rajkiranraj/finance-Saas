from itertools import batched
import json
import os
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from finance.legacy import TABLES, rows, stage
from finance.models import LegacyImport


class Command(BaseCommand):
    help = (
        "Validate an ordered legacy snapshot and optionally apply to an empty target."
    )

    def add_arguments(self, parser):
        parser.add_argument("--source", type=Path, required=True)
        parser.add_argument("--report", type=Path)
        group = parser.add_mutually_exclusive_group(required=True)
        group.add_argument("--dry-run", action="store_true")
        group.add_argument("--apply", action="store_true")

    def handle(self, *args, **opts):
        source = opts["source"].resolve(strict=True)
        if opts["report"] and opts["report"].exists():
            raise CommandError("Select a new report file.")
        if (
            connection.vendor == "sqlite"
            and Path(connection.settings_dict["NAME"]).resolve() == source
        ):
            raise CommandError("Source and target must be distinct.")
        with TemporaryDirectory() as tmp, source.open("rb") as stream:
            db = sqlite3.connect(Path(tmp) / "stage.db")
            try:
                report = stage(stream, db)
                if opts["apply"]:
                    self.apply(db, report)
                else:
                    report["targetCounts"] = {
                        k: m.objects.count() for k, m in TABLES.items()
                    }
                    report["applied"] = False
                if opts["report"]:
                    fd = os.open(
                        opts["report"], os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600
                    )
                    with os.fdopen(fd, "w") as out:
                        json.dump(report, out, indent=2)
            finally:
                db.close()
        self.stdout.write(
            json.dumps(
                {
                    k: report[k]
                    for k in ("sha256", "sourceCounts", "targetCounts", "applied")
                }
            )
        )

    @transaction.atomic
    def apply(self, db, report):
        if connection.vendor == "postgresql":
            with connection.cursor() as cur:
                cur.execute(
                    "LOCK TABLE finance_user, finance_legacyimport IN ACCESS EXCLUSIVE MODE"
                )
        if LegacyImport.objects.exists() or any(
            m.objects.exists() for m in TABLES.values()
        ):
            raise CommandError(
                "Import requires a fresh target; a completed import or conflicting data exists."
            )
        for kind, model in TABLES.items():
            for batch in batched(rows(db, kind, report), 250):
                model.objects.bulk_create(batch, batch_size=250)
                saved = model.objects.in_bulk([row.pk for row in batch])
                for row in batch:
                    if any(
                        getattr(saved[row.pk], f.attname) != getattr(row, f.attname)
                        for f in model._meta.concrete_fields
                    ):
                        raise CommandError(f"Reconciliation failed for {kind}/{row.pk}")
        actual = {k: m.objects.count() for k, m in TABLES.items()}
        if actual != report["sourceCounts"]:
            raise CommandError("Destination count mismatch.")
        connection.check_constraints()
        LegacyImport.objects.create(digest=report["sha256"], counts=actual)
        report.update(targetCounts=actual, applied=True)
