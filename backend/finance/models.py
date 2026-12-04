import uuid
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models
from django.db.models import Q
from django.utils import timezone


class UserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra):
        user = self.model(email=email.strip().casefold(), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password, **extra):
        return self.create_user(
            email, password, is_superuser=True, is_staff=True, **extra
        )


class User(AbstractUser):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4)
    username = None
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=255, blank=True)
    image_url = models.TextField(blank=True)
    clerk_id = models.CharField(max_length=255, unique=True, null=True)
    updated_at = models.DateTimeField(default=timezone.now)
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []
    objects = UserManager()


class Owned(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4)
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        abstract = True


class AccountType(models.TextChoices):
    CURRENT = "CURRENT"
    SAVINGS = "SAVINGS"


class Kind(models.TextChoices):
    INCOME = "INCOME"
    EXPENSE = "EXPENSE"


class Interval(models.TextChoices):
    DAILY = "DAILY"
    WEEKLY = "WEEKLY"
    MONTHLY = "MONTHLY"
    YEARLY = "YEARLY"


class Status(models.TextChoices):
    PENDING = "PENDING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


class Account(Owned):
    name = models.CharField(max_length=255)
    type = models.CharField(max_length=8, choices=AccountType)
    opening = models.BigIntegerField()
    balance = models.BigIntegerField()
    is_default = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user"],
                condition=Q(is_default=True),
                name="one_default_per_user",
            ),
            models.CheckConstraint(
                condition=Q(type__in=AccountType.values), name="account_type_valid"
            ),
        ]


class Transaction(Owned):
    account = models.ForeignKey(
        Account, on_delete=models.PROTECT, related_name="transactions"
    )
    type = models.CharField(max_length=8, choices=Kind)
    amount = models.BigIntegerField()
    description = models.TextField(blank=True)
    date = models.DateTimeField()
    category = models.CharField(max_length=255)
    receipt_url = models.TextField(blank=True)
    is_recurring = models.BooleanField(default=False)
    interval = models.CharField(max_length=8, choices=Interval, null=True)
    next_due = models.DateTimeField(null=True)
    last_processed = models.DateTimeField(null=True)
    schedule_review = models.BooleanField(default=False)
    status = models.CharField(max_length=10, choices=Status, default=Status.COMPLETED)

    class Meta:
        indexes = [
            models.Index(fields=["user", "date"]),
            models.Index(fields=["account", "date"]),
            models.Index(fields=["is_recurring", "next_due"]),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="tx_positive"),
            models.CheckConstraint(
                condition=Q(type__in=Kind.values, status__in=Status.values),
                name="tx_valid_enums",
            ),
        ]


class Budget(Owned):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    amount = models.BigIntegerField()
    last_alert = models.DateTimeField(null=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="budget_positive")
        ]


class Occurrence(models.Model):
    # Keep this identity after deleting a template or deleting a generated transaction.
    source_id = models.UUIDField()
    scheduled = models.DateTimeField()
    generated = models.OneToOneField(Transaction, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["source_id", "scheduled"], name="one_scheduled_occurrence"
            )
        ]


class Notification(Owned):
    kind = models.CharField(max_length=16)
    period = models.CharField(max_length=7)
    payload = models.JSONField()
    delivery = models.CharField(max_length=16, default="local")
    attempts = models.PositiveIntegerField(default=0)
    provider_ref = models.CharField(max_length=255, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "kind", "period"], name="one_period_notification"
            )
        ]


class Payment(Owned):
    plan = models.CharField(max_length=10)
    amount = models.PositiveIntegerField()
    provider_id = models.CharField(max_length=100, unique=True, null=True)
    url = models.URLField(blank=True)
    state = models.CharField(max_length=16, default="requested")


class WebhookEvent(models.Model):
    key = models.CharField(max_length=128, primary_key=True)
    payment = models.ForeignKey(Payment, on_delete=models.PROTECT)
    created_at = models.DateTimeField(default=timezone.now)


class LegacyImport(models.Model):
    digest = models.CharField(max_length=64, primary_key=True)
    imported_at = models.DateTimeField(default=timezone.now)
    counts = models.JSONField()


class ThrottleCache(models.Model):
    cache_key = models.CharField(max_length=255, primary_key=True)
    value = models.TextField()
    expires = models.DateTimeField(db_index=True)


class RecoveryRequest(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, primary_key=True)
    requested_at = models.DateTimeField(default=timezone.now)
    available_at = models.DateTimeField(default=timezone.now)
    attempts = models.PositiveIntegerField(default=0)


class Subscription(Owned):
    user = models.OneToOneField(User, on_delete=models.PROTECT)
    provider_id = models.CharField(max_length=100, unique=True, null=True)
    plan = models.CharField(max_length=12)
    state = models.CharField(max_length=24, default="creating")
    checkout_url = models.URLField(blank=True)
    checkout_reference = models.UUIDField(default=uuid.uuid4, unique=True)
    renewal_at = models.DateTimeField(null=True)
    paid_until = models.DateTimeField(null=True)
    pending_plan = models.CharField(max_length=12, blank=True)
    cancel_pending = models.BooleanField(default=False)
    change_in_progress = models.BooleanField(default=False)
    event_at = models.PositiveBigIntegerField(default=0)


class SubscriptionReceipt(models.Model):
    subscription = models.ForeignKey(Subscription, on_delete=models.PROTECT)
    provider_id = models.CharField(max_length=100, unique=True)
    amount = models.PositiveBigIntegerField()
    charged_at = models.DateTimeField()


class ReceiptUsage(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    period = models.CharField(max_length=7)
    count = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "period"], name="one_receipt_usage_period"),
        ]


class SchedulerHealth(models.Model):
    name = models.CharField(max_length=20, primary_key=True)
    heartbeat = models.DateTimeField()
    healthy = models.BooleanField()


class SavingsGoal(Owned):
    account = models.ForeignKey(Account, on_delete=models.PROTECT)
    name = models.CharField(max_length=100)
    target = models.BigIntegerField()
    target_date = models.DateField(null=True, blank=True)
    archived = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=Q(target__gt=0), name="goal_target_positive"),
            models.UniqueConstraint(fields=["account"], condition=Q(archived=False), name="one_active_goal_per_account"),
        ]


class CategoryRule(Owned):
    phrase = models.CharField(max_length=100)
    type = models.CharField(max_length=8, choices=Kind)
    category = models.CharField(max_length=255)
    enabled = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "type", "phrase"], name="unique_category_rule_phrase"),
        ]


class NotificationPreference(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, primary_key=True)
    report_email = models.BooleanField(default=True)
    alert_email = models.BooleanField(default=True)
