"""Read a versioned, ordered NDJSON export. Monetary values never pass through float."""

from datetime import datetime
from hashlib import sha256
import json
import sqlite3
from uuid import UUID
from django.core.exceptions import ValidationError as ModelError
from django.core.management.base import CommandError
from django.core.validators import validate_email
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from .models import (
    Account,
    AccountType,
    Budget,
    Interval,
    Kind,
    Status,
    Transaction,
    User,
)
from .values import CATEGORIES, LIMIT, paise, rupees

TABLES = {
    "users": User,
    "accounts": Account,
    "transactions": Transaction,
    "budgets": Budget,
}
FIELDS = {
    "users": "clerkUserId email name imageUrl",
    "accounts": "userId name type balance isDefault",
    "transactions": "userId accountId type amount description date category receiptUrl isRecurring recurringInterval nextRecurringDate lastProcessed status",
    "budgets": "userId amount lastAlertSent",
}
FIELDS = {
    key: ("id createdAt updatedAt " + value).split() for key, value in FIELDS.items()
}


def timestamp(value):
    parsed = datetime.fromisoformat(value)
    if parsed.utcoffset() is None:
        raise ValueError("ambiguous timestamp (offset required)")
    return parsed


def string(value, maximum, nullable=False):
    if nullable and value is None:
        return ""
    if (
        not isinstance(value, str)
        or (not nullable and not value.strip())
        or len(value) > maximum
        or "\0" in value
    ):
        raise ValueError("invalid text")
    return value


def enum(value, choices):
    if value not in choices:
        raise ValueError("invalid enum")
    return value


def flag(value):
    if type(value) is not bool:
        raise ValueError("invalid boolean")
    return value


def convert(table, row):
    if set(row) != set(FIELDS[table]):
        raise ValueError("incorrect fields")
    values = dict(id=UUID(row["id"]), updated_at=timestamp(row["updatedAt"]))
    created = timestamp(row["createdAt"])
    if table == "users":
        email = string(row["email"], 254).strip().casefold()
        validate_email(email)
        return User(
            **values,
            email=email,
            clerk_id=string(row["clerkUserId"], 255),
            date_joined=created,
            name=string(row["name"], 255, True),
            image_url=string(row["imageUrl"], 8192, True),
        )
    values.update(user_id=UUID(row["userId"]), created_at=created)
    if table == "accounts":
        balance = paise(row["balance"])
        return Account(
            **values,
            name=string(row["name"], 255),
            type=enum(row["type"], AccountType.values),
            is_default=flag(row["isDefault"]),
            balance=balance,
            opening=balance,
        )
    amount = paise(row["amount"], True)
    if table == "budgets":
        return Budget(
            **values,
            amount=amount,
            last_alert=timestamp(row["lastAlertSent"])
            if row["lastAlertSent"] is not None
            else None,
        )
    date = timestamp(row["date"])
    recurring = flag(row["isRecurring"])
    interval = enum(row["recurringInterval"], [None, *Interval.values])
    due = (
        timestamp(row["nextRecurringDate"])
        if row["nextRecurringDate"] is not None
        else None
    )
    last = timestamp(row["lastProcessed"]) if row["lastProcessed"] is not None else None
    category = string(row["category"], 255)
    kind = enum(row["type"], Kind.values)
    review = bool(
        (
            recurring
            and (
                not interval
                or not due
                or due <= date
                or (last and due <= last)
                or category not in CATEGORIES[kind]
            )
        )
        or (not recurring and (interval or due))
    )
    return Transaction(
        **values,
        account_id=UUID(row["accountId"]),
        amount=amount,
        type=kind,
        category=category,
        description=string(row["description"], 1000000, True),
        receipt_url=string(row["receiptUrl"], 8192, True),
        date=date,
        is_recurring=recurring,
        interval=interval,
        next_due=due,
        last_processed=last,
        schedule_review=review,
        status=enum(row["status"], Status.values),
    )


def stage(source, db):
    db.executescript("""
        CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT UNIQUE, clerk TEXT UNIQUE);
        CREATE TABLE accounts(id TEXT PRIMARY KEY, owner TEXT, balance INTEGER, def INTEGER);
        CREATE UNIQUE INDEX one_default ON accounts(owner) WHERE def=1;
        CREATE TABLE budgets(id TEXT PRIMARY KEY, owner TEXT UNIQUE);
        CREATE TABLE entries(kind TEXT, id TEXT, body TEXT, PRIMARY KEY(kind,id));
        CREATE TABLE effects(account TEXT, owner TEXT, month TEXT, kind TEXT, amount INTEGER);
        CREATE INDEX effects_account ON effects(account);
        CREATE INDEX effects_month ON effects(owner,month);
    """)
    counts = dict.fromkeys(TABLES, 0)
    warnings = {"unknownCategories": [], "reviewSchedules": [], "missingDefaults": []}
    digest = sha256()
    body_hash = sha256()
    last_table = 0
    footer = None
    for line, raw in enumerate(
        iter(lambda: source.readline(8 * 1024 * 1024 + 1), b""), 1
    ):
        try:
            if len(raw) > 8 * 1024 * 1024:
                raise ValueError("row too large")
            digest.update(raw)
            obj = json.loads(raw)
            if line == 1:
                if obj.get("format") != "welth-prisma-v1":
                    raise ValueError("unsupported format")
                continue
            if footer is not None:
                raise ValueError("unexpected row after footer")
            if "sha256" in obj:
                footer = obj
                continue
            body_hash.update(raw)
            kind, row = obj["table"], obj["row"]
            index = list(TABLES).index(kind)
            if index < last_table:
                raise ValueError("table order")
            last_table = index
            m = convert(kind, row)
            pk = str(m.pk)
            db.execute(
                "INSERT INTO entries VALUES (?,?,?)", (kind, pk, json.dumps(row))
            )
            if kind == "users":
                db.execute(
                    "INSERT INTO users VALUES (?,?,?)", (pk, m.email, m.clerk_id)
                )
            else:
                owner = str(m.user_id)
                if not db.execute(
                    "SELECT 1 FROM users WHERE id=?", (owner,)
                ).fetchone():
                    raise ValueError("unknown owner")
                if kind == "accounts":
                    db.execute(
                        "INSERT INTO accounts VALUES (?,?,?,?)",
                        (pk, owner, m.balance, m.is_default),
                    )
                elif kind == "budgets":
                    db.execute("INSERT INTO budgets VALUES (?,?)", (pk, owner))
                else:
                    account = str(m.account_id)
                    if not db.execute(
                        "SELECT 1 FROM accounts WHERE id=? AND owner=?",
                        (account, owner),
                    ).fetchone():
                        raise ValueError("unknown or cross-owner account")
                    month = timezone.localtime(m.date).strftime("%Y-%m")
                    db.execute(
                        "INSERT INTO effects VALUES (?,?,?,?,?)",
                        (account, owner, month, m.type, m.amount),
                    )
                    if m.category not in CATEGORIES[m.type]:
                        warnings["unknownCategories"].append(pk)
                    if m.schedule_review:
                        warnings["reviewSchedules"].append(pk)
            counts[kind] += 1
        except (
            ValueError,
            TypeError,
            KeyError,
            AttributeError,
            ModelError,
            ValidationError,
            sqlite3.IntegrityError,
        ) as exc:
            # IDs and error classes only. Input values may contain financial data or PII.
            reason = (
                str(exc)
                if type(exc) is ValueError
                and str(exc)
                in (
                    "unknown or cross-owner account",
                    "unknown owner",
                    "ambiguous timestamp (offset required)",
                )
                else type(exc).__name__
            )
            if isinstance(exc, ValidationError):
                reason = "invalid monetary value: " + str(exc.detail[0])
            elif isinstance(exc, sqlite3.IntegrityError):
                reason = str(exc)
            elif isinstance(exc, ModelError):
                reason = "invalid normalized email"
            raise CommandError(
                f"Invalid snapshot line {line}: {reason}. Review privately before retry."
            ) from None
    if footer != {"counts": counts, "sha256": body_hash.hexdigest()}:
        raise CommandError("Snapshot count or checksum mismatch.")
    accounts = {}
    for pk, balance in db.execute("SELECT id,balance FROM accounts"):
        signed = sum(
            n if k == "INCOME" else -n
            for k, n in db.execute(
                "SELECT kind,amount FROM effects WHERE account=?", (pk,)
            )
        )
        opening = balance - signed
        if abs(opening) > LIMIT:
            raise CommandError(f"Inferred opening balance exceeds limit for {pk}")
        accounts[pk] = {
            "balance": rupees(balance),
            "signed": rupees(signed),
            "inferredOpening": rupees(opening),
        }
    warnings["missingDefaults"] = [
        x[0]
        for x in db.execute(
            "SELECT owner FROM accounts GROUP BY owner HAVING SUM(def)=0"
        )
    ]
    monthly = {}
    for owner, period, kind, amount in db.execute(
        "SELECT owner,month,kind,amount FROM effects"
    ):
        bucket = monthly.setdefault(owner, {}).setdefault(
            period, {"INCOME": 0, "EXPENSE": 0, "count": 0}
        )
        bucket[kind] += amount
        bucket["count"] += 1
    for periods in monthly.values():
        for sums in periods.values():
            for key in ("INCOME", "EXPENSE"):
                sums[key] = rupees(sums[key])
    budgets = {
        pk: rupees(paise(json.loads(body)["amount"]))
        for pk, body in db.execute("SELECT id,body FROM entries WHERE kind='budgets'")
    }
    return {
        "sha256": digest.hexdigest(),
        "sourceCounts": counts,
        "accounts": accounts,
        "monthly": monthly,
        "budgets": budgets,
        "warnings": warnings,
    }


def rows(db, kind, report):
    for (body,) in db.execute(
        "SELECT body FROM entries WHERE kind=? ORDER BY rowid", (kind,)
    ):
        m = convert(kind, json.loads(body))
        if kind == "users":
            m.set_unusable_password()
        if kind == "accounts":
            m.opening = paise(report["accounts"][str(m.pk)]["inferredOpening"])
        yield m
