import uuid

from django.conf import settings
from django.db import models


class OrderStatus(models.TextChoices):
    NEW = "NEW", "Yangi"
    CONFIRMED = "CONFIRMED", "Tasdiqlandi"
    PROCESSING = "PROCESSING", "Tayyorlanmoqda"
    READY = "READY", "Tayyor"
    COMPLETED = "COMPLETED", "Yakunlandi"
    CANCELLED = "CANCELLED", "Bekor qilindi"


ALLOWED_TRANSITIONS: dict[str, frozenset[str]] = {
    OrderStatus.NEW: frozenset({OrderStatus.CONFIRMED, OrderStatus.CANCELLED}),
    OrderStatus.CONFIRMED: frozenset({OrderStatus.PROCESSING, OrderStatus.READY, OrderStatus.CANCELLED}),
    OrderStatus.PROCESSING: frozenset({OrderStatus.READY, OrderStatus.CANCELLED}),
    OrderStatus.READY: frozenset({OrderStatus.COMPLETED, OrderStatus.CANCELLED}),
    OrderStatus.COMPLETED: frozenset(),
    OrderStatus.CANCELLED: frozenset(),
}

OPEN_STATUSES = (OrderStatus.NEW, OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.READY)


class DeliveryMethod(models.TextChoices):
    DELIVERY = "DELIVERY", "Yetkazib berish"
    PICKUP = "PICKUP", "Do'kondan olib ketish"


class Order(models.Model):
    number = models.CharField(max_length=20, unique=True)
    customer = models.ForeignKey("customers.Customer", on_delete=models.PROTECT, related_name="orders")
    status = models.CharField(max_length=12, choices=OrderStatus.choices, default=OrderStatus.NEW, db_index=True)

    customer_name = models.CharField(max_length=160)
    phone = models.CharField(max_length=32)
    delivery_method = models.CharField(max_length=10, choices=DeliveryMethod.choices)
    address = models.CharField(max_length=300, blank=True)
    customer_note = models.CharField(max_length=500, blank=True)

    subtotal = models.PositiveBigIntegerField()
    delivery_fee = models.PositiveBigIntegerField(null=True, blank=True, help_text="Empty = agreed by phone")
    total = models.PositiveBigIntegerField()
    items_count = models.PositiveIntegerField(default=0)

    idempotency_key = models.UUIDField(default=uuid.uuid4)
    language = models.CharField(max_length=4, default="uz")
    cancel_reason = models.CharField(max_length=300, blank=True)

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["customer", "idempotency_key"], name="uniq_order_idempotency"),
        ]

    def __str__(self) -> str:
        return self.number

    def can_transition_to(self, status: str) -> bool:
        return status in ALLOWED_TRANSITIONS.get(self.status, frozenset())


class OrderItem(models.Model):
    """Snapshot of what was bought; later catalog edits never change it."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey("catalog.Product", on_delete=models.SET_NULL, null=True, blank=True)
    variant = models.ForeignKey("catalog.ProductVariant", on_delete=models.SET_NULL, null=True, blank=True)
    product_name = models.CharField(max_length=200)
    product_slug = models.CharField(max_length=220, blank=True)
    variant_label = models.CharField(max_length=300, blank=True)
    sku = models.CharField(max_length=64)
    attributes = models.JSONField(default=list, blank=True)
    condition = models.CharField(max_length=8, blank=True)
    warranty_months = models.PositiveSmallIntegerField(default=0)
    image = models.CharField(max_length=300, blank=True)
    unit_price = models.PositiveBigIntegerField()
    quantity = models.PositiveIntegerField()
    line_total = models.PositiveBigIntegerField()

    class Meta:
        ordering = ["id"]


class OrderStatusEvent(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="events")
    from_status = models.CharField(max_length=12, blank=True)
    to_status = models.CharField(max_length=12)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    by_customer = models.BooleanField(default=False)
    note = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]


class OrderNote(models.Model):
    """Internal staff note; never shown to the customer."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="notes")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    text = models.TextField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
