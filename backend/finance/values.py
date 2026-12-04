import calendar
import re
from datetime import datetime, timedelta
from decimal import Decimal
from django.utils import timezone
from rest_framework.exceptions import ValidationError

# Fits the database and permits exact individual values in JS chart minor units.
LIMIT = 999_999_999_999_999
CATEGORIES = {
    "INCOME": "salary freelance investments business rental other-income".split(),
    "EXPENSE": "housing transportation groceries utilities entertainment food shopping healthcare education personal travel insurance gifts bills other-expense".split(),
}


def paise(value, positive=False):
    if not isinstance(value, str) or not re.fullmatch(
        r"-?[0-9]{1,14}(?:\.[0-9]{1,30})?", value
    ):
        raise ValidationError("Supply an INR decimal string.")
    number = Decimal(value)
    if abs(number) > Decimal(LIMIT) / 100 or number != number.quantize(Decimal(".01")):
        raise ValidationError("Amount exceeds supported INR precision or range.")
    cents = int(number * 100)
    if positive and cents <= 0:
        raise ValidationError("Amount must be positive.")
    return cents


def rupees(n):
    return f"{'-' if n < 0 else ''}{abs(n) // 100}.{abs(n) % 100:02d}"


def advance(stamp, interval, anchor):
    local = timezone.localtime(stamp)
    if interval in ("DAILY", "WEEKLY"):
        return local + timedelta(days=1 if interval == "DAILY" else 7)
    index = local.year * 12 + local.month - 1 + (1 if interval == "MONTHLY" else 12)
    year, month = divmod(index, 12)
    return local.replace(
        year=year,
        month=month + 1,
        day=min(
            timezone.localtime(anchor).day, calendar.monthrange(year, month + 1)[1]
        ),
    )


def month_window(month=None):
    try:
        start = datetime.strptime(
            month or timezone.localdate().strftime("%Y-%m"), "%Y-%m"
        )
        start = timezone.make_aware(start)
        end = advance(start, "MONTHLY", start)
    except (ValueError, OverflowError):
        raise ValidationError("Expected month YYYY-MM.")
    return start, end
