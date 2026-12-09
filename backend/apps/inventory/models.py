from django.conf import settings
from django.db import models
from django.db.models import Q


class Inventory(models.Model):
    variant = models.OneToOneField("catalog.ProductVariant", on_delete=models.CASCADE, related_name="inventory")
    quantity = models.IntegerField(default=0)
    low_stock_threshold = models.PositiveIntegerField(
        null=True, blank=True, help_text="Empty = use the store-wide threshold"
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "inventory"
        # Last line of defence: the database itself refuses negative stock.
        constraints = [models.CheckConstraint(condition=Q(quantity__gte=0), name="inventory_quantity_non_negative")]

    def __str__(self) -> str:
        return f"{self.variant.sku}: {self.quantity}"


class StockMovement(models.Model):
    class Reason(models.TextChoices):
        ORDER = "ORDER", "Order placed"
        ORDER_CANCELLED = "ORDER_CANCELLED", "Order cancelled"
        RESTOCK = "RESTOCK", "Restock"
        ADJUSTMENT = "ADJUSTMENT", "Manual adjustment"
        INITIAL = "INITIAL", "Initial stock"

    variant = models.ForeignKey("catalog.ProductVariant", on_delete=models.CASCADE, related_name="stock_movements")
    delta = models.IntegerField()
    quantity_after = models.IntegerField()
    reason = models.CharField(max_length=20, choices=Reason.choices)
    order = models.ForeignKey("orders.Order", on_delete=models.SET_NULL, null=True, blank=True)
    note = models.CharField(max_length=200, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
