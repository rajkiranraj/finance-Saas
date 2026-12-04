"""Run with an explicit read-only source connection. Writes a new private snapshot."""

import argparse
from datetime import datetime
from decimal import Decimal
import hashlib
import json
import os
from pathlib import Path
import sys
from zoneinfo import ZoneInfo

import django
import psycopg
from psycopg import sql

# Field map only; no database access through Django.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()
from finance.legacy import FIELDS


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument(
        "--source-zone",
        required=True,
        help="Verified interpretation of timestamp-without-time-zone columns",
    )
    args = parser.parse_args()
    zone = ZoneInfo(args.source_zone)

    def encode(value):
        if isinstance(value, datetime):
            if value.tzinfo is None:
                value = value.replace(tzinfo=zone)
                if value.utcoffset() != value.replace(fold=1).utcoffset():
                    raise ValueError("Ambiguous source wall-clock timestamp")
            return value.isoformat()
        if isinstance(value, Decimal):
            return format(value, "f")
        raise TypeError("Unsupported source type")

    digest = hashlib.sha256()
    counts = {}
    fd = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with (
            os.fdopen(fd, "wb") as out,
            psycopg.connect(os.environ["LEGACY_SOURCE_URL"]) as conn,
        ):
            conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            out.write(
                (
                    json.dumps(
                        {
                            "format": "welth-prisma-v1",
                            "sourceZone": args.source_zone,
                            "serverVersion": conn.info.server_version,
                        }
                    )
                    + "\n"
                ).encode()
            )
            for table, fields in FIELDS.items():
                counts[table] = 0
                with conn.cursor(name="snapshot") as cursor:
                    cursor.execute(
                        sql.SQL("SELECT {} FROM {} ORDER BY id").format(
                            sql.SQL(",").join(map(sql.Identifier, fields)),
                            sql.Identifier("public", table),
                        )
                    )
                    for values in cursor:
                        raw = (
                            json.dumps(
                                {"table": table, "row": dict(zip(fields, values))},
                                default=encode,
                            )
                            + "\n"
                        ).encode()
                        out.write(raw)
                        digest.update(raw)
                        counts[table] += 1
            out.write(
                (
                    json.dumps({"counts": counts, "sha256": digest.hexdigest()}) + "\n"
                ).encode()
            )
    except BaseException:
        args.output.unlink()
        raise


if __name__ == "__main__":
    main()
