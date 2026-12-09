from django.contrib.auth.models import AbstractUser, UserManager
from django.db import models


class Role(models.TextChoices):
    SUPERADMIN = "SUPERADMIN", "Superadmin"
    MANAGER = "MANAGER", "Manager"
    OPERATOR = "OPERATOR", "Operator"


class StaffUserManager(UserManager):
    def create_superuser(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("role", Role.SUPERADMIN)
        return super().create_superuser(username, email, password, **extra_fields)


class User(AbstractUser):
    """Dashboard staff account. Store customers live in ``customers.Customer``."""

    role = models.CharField(max_length=16, choices=Role.choices, default=Role.OPERATOR)
    phone = models.CharField(max_length=32, blank=True)
    telegram_id = models.BigIntegerField(null=True, blank=True, unique=True)

    objects = StaffUserManager()

    @property
    def display_name(self) -> str:
        return self.get_full_name() or self.username
