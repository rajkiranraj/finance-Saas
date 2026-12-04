import csv
import hashlib
from collections import Counter
from datetime import date
from io import StringIO

from django.core import signing
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.serializers import UUIDField

from . import services
from .api import FinanceView, TxInput, validate
from .models import Transaction
from .values import CATEGORIES, rupees

HEADERS = ["Date", "Type", "Amount (INR)", "Category", "Description"]


def inspect_csv(user, account, source):
    reader = csv.DictReader(StringIO(source, newline=""), strict=True)
    errors, valid, duplicates = [], [], []
    try:
        if reader.fieldnames != HEADERS:
            raise ValidationError("Use the WelthIQ CSV columns: " + ", ".join(HEADERS))
        rows = list(reader)
    except csv.Error:
        raise ValidationError("The CSV contains malformed quoting.") from None
    if not 1 <= len(rows) <= 500:
        raise ValidationError("Upload between 1 and 500 transactions per file.")
    dates = set()
    for index, row in enumerate(rows, start=2):
        try:
            if None in row or None in row.values():
                raise ValueError("Expected five fields.")
            day = date.fromisoformat(row["Date"].strip())
            if day > timezone.localdate():
                raise ValueError("Date cannot be in the future.")
            description = row["Description"]
            if description.startswith("'") and description[1:].lstrip().startswith(("=", "+", "-", "@")):
                description = description[1:]
            values = validate(TxInput, {
                "accountId": str(account.pk), "type": row["Type"].strip().upper(),
                "date": day.isoformat() + "T12:00:00", "amount": row["Amount (INR)"].strip(),
                "category": row["Category"].strip(), "description": description,
            })
            if values["category"] not in CATEGORIES[values["type"]]:
                raise ValueError("Category does not match the transaction type.")
            dates.add(day)
            valid.append((index, day, values))
        except (ValidationError, ValueError):
            errors.append({"row": index, "message": "Check the date, type, INR amount, category and description."})
    if not valid:
        return [], duplicates, errors
    # Match the exact ledger fields on the installation's calendar date.
    existing = Transaction.objects.filter(user=user, account=account, date__date__range=(min(dates), max(dates)))
    seen = Counter(
        (timezone.localtime(row.date).date(), row.type, row.amount, row.category, row.description)
        for row in existing.iterator()
    )
    ready = []
    for index, day, values in valid:
        fingerprint = (day, values["type"], values["amount"], values["category"], values["description"])
        if seen[fingerprint]:
            duplicates.append(index)
        else:
            ready.append((index, values))
        seen[fingerprint] += 1
    return ready, duplicates, errors


class CsvImport(FinanceView):
    def post(self, request):
        source = request.data.get("csv")
        account_id = request.data.get("accountId")
        if not isinstance(source, str) or len(source.encode("utf-8")) > 256 * 1024:
            raise ValidationError("Upload a UTF-8 CSV up to 256 KiB.")
        account_id = UUIDField().run_validation(account_id)
        source = source.removeprefix("\ufeff")
        proof = [str(request.user.pk), str(account_id), hashlib.sha256(source.encode()).hexdigest()]
        token = request.data.get("previewToken")
        with transaction.atomic():
            if token:
                try:
                    if not isinstance(token, str) or signing.loads(token, salt="finance-csv", max_age=600) != proof:
                        raise signing.BadSignature()
                except signing.BadSignature:
                    raise ValidationError("Preview this file again before importing.") from None
                services.lock_user(request.user)
            account = services.owned_account(request.user, account_id)
            ready, duplicates, errors = inspect_csv(request.user, account, source)
            if token:
                if errors:
                    raise ValidationError("Correct the invalid rows before importing.")
                for _, values in ready:
                    services.save_transaction(request.user, values)
                return Response({"imported": len(ready), "duplicates": duplicates})
            return Response({
                "ready": len(ready), "duplicates": duplicates, "errors": errors,
                "rows": [
                    {"row": index, "description": v["description"], "amount": rupees(v["amount"]), "category": v["category"]}
                    for index, v in ready[:10]
                ],
                "previewToken": signing.dumps(proof, salt="finance-csv") if ready and not errors else None,
            })
