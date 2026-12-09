from django.core.cache import cache
from django.db import models

_CACHE_KEY = "core:store_settings"


class StoreSettings(models.Model):
    """Singleton with business information editable from the dashboard."""

    store_name = models.CharField(max_length=120, default="MACBOOKUZ")
    tagline = models.CharField(max_length=200, blank=True)
    tagline_ru = models.CharField(max_length=200, blank=True)

    phone = models.CharField(max_length=32, blank=True)
    phone_secondary = models.CharField(max_length=32, blank=True)
    support_username = models.CharField(
        max_length=64, blank=True, help_text="Telegram username for support, without @"
    )
    email = models.EmailField(blank=True)
    instagram_url = models.URLField(blank=True)

    address = models.CharField(max_length=300, blank=True)
    address_ru = models.CharField(max_length=300, blank=True)
    map_url = models.URLField(blank=True)
    working_hours = models.CharField(max_length=120, blank=True)

    delivery_enabled = models.BooleanField(default=True)
    pickup_enabled = models.BooleanField(default=True)
    delivery_fee = models.PositiveBigIntegerField(
        null=True, blank=True, help_text="Empty = agreed with the operator; 0 = free"
    )
    delivery_info = models.TextField(blank=True)
    delivery_info_ru = models.TextField(blank=True)
    pickup_info = models.TextField(blank=True)
    pickup_info_ru = models.TextField(blank=True)
    warranty_info = models.TextField(blank=True)
    warranty_info_ru = models.TextField(blank=True)

    currency_code = models.CharField(max_length=8, default="UZS")
    currency_label = models.CharField(max_length=16, default="so'm")
    currency_label_ru = models.CharField(max_length=16, default="сум")

    low_stock_threshold = models.PositiveIntegerField(default=2)
    max_quantity_per_item = models.PositiveIntegerField(default=10)
    orders_chat_id = models.CharField(
        max_length=32, blank=True, help_text="Telegram chat id that receives new-order alerts"
    )

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Store settings"
        verbose_name_plural = "Store settings"

    def __str__(self) -> str:
        return self.store_name

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)
        cache.delete(_CACHE_KEY)

    @classmethod
    def load(cls) -> "StoreSettings":
        obj = cache.get(_CACHE_KEY)
        if obj is None:
            obj, _ = cls.objects.get_or_create(pk=1)
            cache.set(_CACHE_KEY, obj, 300)
        return obj
