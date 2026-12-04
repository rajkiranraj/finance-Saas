import os
import re

from django.core.management.base import BaseCommand, CommandError
from rest_framework.exceptions import APIException

from finance import billing


class Command(BaseCommand):
    help = "Verify Razorpay configuration and read the configured plans. No checkout or writes."
    requires_system_checks = []

    def handle(self, **options):
        key_id = os.getenv("RAZORPAY_KEY_ID", "")
        match = re.fullmatch(r"rzp_(test|live)_[A-Za-z0-9]+", key_id)
        if not match or not os.getenv("RAZORPAY_KEY_SECRET"):
            raise CommandError("Set the Razorpay key ID and key secret from the same dashboard mode.")
        if not billing.plans_configured():
            raise CommandError("Set three distinct Razorpay monthly plan IDs.")
        if not billing.webhook_secret():
            raise CommandError("Set the Razorpay subscription webhook secret.")

        for plan in billing.plan_ids():
            try:
                billing.verify_plan(plan)
            except APIException as error:
                raise CommandError(f"{plan.capitalize()} plan check failed. {error.detail}") from None
        self.stdout.write(self.style.SUCCESS(f"Razorpay {match[1]} credentials and three monthly INR plans verified."))
