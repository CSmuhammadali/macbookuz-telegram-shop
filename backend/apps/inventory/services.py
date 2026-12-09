from django.db import transaction

from apps.core.exceptions import ServiceError
from apps.core.models import StoreSettings

from .models import Inventory, StockMovement


def stock_status(quantity: int, threshold: int | None = None) -> str:
    if quantity <= 0:
        return "out_of_stock"
    limit = threshold if threshold is not None else StoreSettings.load().low_stock_threshold
    return "low_stock" if quantity <= limit else "in_stock"


def inventory_status(inventory: Inventory | None) -> str:
    if inventory is None:
        return "out_of_stock"
    return stock_status(inventory.quantity, inventory.low_stock_threshold)


def lock_inventories(variant_ids) -> dict[int, Inventory]:
    """Row-lock inventories in a stable order so concurrent orders cannot deadlock.

    Must run inside the caller's transaction; Django refuses select_for_update otherwise.
    """
    rows = Inventory.objects.select_for_update().filter(variant_id__in=variant_ids).order_by("variant_id")
    return {row.variant_id: row for row in rows}


def apply_movement(inventory: Inventory, delta: int, reason: str, *, order=None, actor=None, note: str = ""):
    """Change stock on an already-locked inventory row and record the movement."""
    new_quantity = inventory.quantity + delta
    if new_quantity < 0:
        raise ServiceError("insufficient_stock", "Omborda yetarli mahsulot yo'q.")
    inventory.quantity = new_quantity
    inventory.save(update_fields=["quantity", "updated_at"])
    StockMovement.objects.create(
        variant_id=inventory.variant_id,
        delta=delta,
        quantity_after=new_quantity,
        reason=reason,
        order=order,
        actor=actor,
        note=note[:200],
    )
    return inventory


@transaction.atomic
def set_stock(variant, quantity: int, *, actor=None, note: str = "") -> Inventory:
    if quantity < 0:
        raise ServiceError("invalid_quantity", "Miqdor manfiy bo'lishi mumkin emas.")
    inventory, _ = Inventory.objects.get_or_create(variant=variant)
    inventory = Inventory.objects.select_for_update().get(pk=inventory.pk)
    delta = quantity - inventory.quantity
    if delta:
        reason = StockMovement.Reason.RESTOCK if delta > 0 else StockMovement.Reason.ADJUSTMENT
        apply_movement(inventory, delta, reason, actor=actor, note=note)
    return inventory
