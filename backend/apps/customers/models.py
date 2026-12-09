from django.db import models


class Customer(models.Model):
    """A store customer, identified by a verified Telegram account."""

    telegram_id = models.BigIntegerField(unique=True)
    first_name = models.CharField(max_length=128, blank=True)
    last_name = models.CharField(max_length=128, blank=True)
    username = models.CharField(max_length=64, blank=True)
    photo_url = models.URLField(max_length=500, blank=True)
    language_code = models.CharField(max_length=8, blank=True)
    is_premium = models.BooleanField(default=False)

    phone = models.CharField(max_length=32, blank=True)
    full_name = models.CharField(max_length=160, blank=True, help_text="Name the customer gave at checkout")
    default_address = models.CharField(max_length=300, blank=True)

    is_blocked = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["phone"]), models.Index(fields=["username"])]

    def __str__(self) -> str:
        return self.display_name

    # DRF treats request.user.is_authenticated as the login signal.
    is_authenticated = True
    is_anonymous = False

    @property
    def display_name(self) -> str:
        return self.full_name or " ".join(p for p in (self.first_name, self.last_name) if p) or (
            f"@{self.username}" if self.username else f"ID {self.telegram_id}"
        )

    @property
    def language(self) -> str:
        return "ru" if self.language_code.startswith("ru") else "uz"
