from uuid import UUID

from django.core.management.base import BaseCommand, CommandError
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import APIException
from finance.clerk import fetch_profile
from finance.models import User


class Command(BaseCommand):
    help = "Link one reviewed finance owner to a verified Clerk subject. Default is dry-run."

    def add_arguments(self, parser):
        parser.add_argument("--user", type=UUID, required=True)
        parser.add_argument("--clerk-id", required=True)
        parser.add_argument("--apply", action="store_true")

    def handle(self, *args, **opts):
        subject = opts["clerk_id"]
        try:
            profile = fetch_profile(subject)
        except APIException as error:
            raise CommandError(str(error.detail)) from None
        try:
            with transaction.atomic():
                user = User.objects.select_for_update().get(
                    pk=opts["user"], is_active=True
                )
                if user.email.casefold() != profile["email"] or user.clerk_id not in (
                    None,
                    subject,
                ):
                    raise CommandError(
                        "Owner or verified primary email does not match."
                    )
                if User.objects.filter(clerk_id=subject).exclude(pk=user.pk).exists():
                    raise CommandError(
                        "Clerk identity already belongs to another owner."
                    )
                if opts["apply"]:
                    user.clerk_id = subject
                    user.name = profile["name"]
                    user.image_url = profile["image_url"]
                    user.set_unusable_password()
                    user.updated_at = timezone.now()
                    user.save(
                        update_fields=[
                            "clerk_id",
                            "name",
                            "image_url",
                            "password",
                            "updated_at",
                        ]
                    )
        except (User.DoesNotExist, IntegrityError):
            raise CommandError("Unable to bind this owner and identity.") from None
        self.stdout.write(
            "Linked existing finance owner."
            if opts["apply"]
            else "Validated. Use --apply to link."
        )
