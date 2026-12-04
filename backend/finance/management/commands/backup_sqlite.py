import os
import sqlite3
from pathlib import Path
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError


def backup(source, destination):
    if not source.is_file():
        raise CommandError("Source is missing.")
    fd = os.open(destination, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    os.close(fd)
    try:
        from contextlib import closing

        with (
            closing(
                sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True)
            ) as src,
            closing(sqlite3.connect(destination)) as dst,
        ):
            src.backup(dst, pages=256)
            if (
                dst.execute("PRAGMA integrity_check").fetchall() != [("ok",)]
                or dst.execute("PRAGMA foreign_key_check").fetchone()
            ):
                raise CommandError("Backup integrity check failed.")
    except BaseException:
        destination.unlink()
        raise


class Command(BaseCommand):
    help = (
        "Create a consistent backup or restore to a new file using SQLite's backup API."
    )

    def add_arguments(self, parser):
        parser.add_argument("--output", type=Path, required=True)
        parser.add_argument("--restore-from", type=Path)

    def handle(self, *args, **opts):
        db = settings.DATABASES["default"]
        if not db["ENGINE"].endswith("sqlite3"):
            raise CommandError("SQLite installation required.")
        backup(opts["restore_from"] or Path(db["NAME"]), opts["output"])
        self.stdout.write("Created and verified new database file.")
