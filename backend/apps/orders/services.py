import logging
import secrets
import uuid

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.cart.models import Cart
from apps.cart.services import cart_items_queryset
from apps.core.exceptions import ServiceError
from apps.core.models import StoreSettings
from apps.inventory.models import StockMovement
from apps.inventory.services import apply_movement, lock_inventories
from apps.notifications import services as notifications

from .models import DeliveryMethod, Order, OrderItem, OrderStatus, OrderStatusEvent

logger = logging.getLogger(__name__)


def _generate_number() -> str:
    today = timezone.localdate().strftime("%y%m%d")
    for _ in range(20):
        number = f"MZ-{today}-{secrets.randbelow(9000) + 1000}"
        if not Order.objects.filter(number=number).exists():
            return number
    return f"MZ-{today}-{secrets.token_hex(3).upper()}"


def _image_snapshot(variant) -> str:
    images = list(variant.product.images.all())
    if not images:
        return ""
    color_ids = {v.pk for v in variant.values.all() if v.attribute.kind == "COLOR"}
    match = next((img for img in images if img.color_value_id in color_ids), images[0])
    chosen = match.thumbnail or match.image
    return chosen.name if chosen else ""


def create_order(
    customer,
    *,
    customer_name: str,
    phone: str,
    delivery_method: str,
    address: str = "",
    note: str = "",
    idempotency_key: uuid.UUID,
    language: str = "uz",
) -> tuple[Order, bool]:
    """Create an order from the customer's cart. Returns (order, created)."""
    store = StoreSettings.load()
    if delivery_method == DeliveryMethod.DELIVERY and not store.delivery_enabled:
        raise ServiceError("delivery_disabled", "Yetkazib berish hozircha mavjud emas.")
    if delivery_method == DeliveryMethod.PICKUP and not store.pickup_enabled:
        raise ServiceError("pickup_disabled", "Do'kondan olib ketish hozircha mavjud emas.")
    if delivery_method == DeliveryMethod.DELIVERY and len(address.strip()) < 5:
        raise ServiceError("address_required", "Yetkazib berish manzilini kiriting.", details={"address": ["required"]})

    try:
        with transaction.atomic():
            # Serialise checkouts per customer: a double-tap waits here, then sees the first order.
            cart, _ = Cart.objects.get_or_create(customer=customer)
            Cart.objects.select_for_update().get(pk=cart.pk)

            existing = Order.objects.filter(customer=customer, idempotency_key=idempotency_key).first()
            if existing:
                return existing, False

            items = list(cart_items_queryset(cart))
            if not items:
                raise ServiceError("cart_empty", "Savatingiz bo'sh.")

            inventories = lock_inventories([item.variant_id for item in items])
            problems = []
            for item in items:
                variant = item.variant
                inventory = inventories.get(variant.pk)
                available = inventory.quantity if inventory else 0
                sellable = variant.is_active and variant.product.is_active and variant.product.category.is_active
                if not sellable or available < item.quantity:
                    problems.append(
                        {
                            "cart_item_id": item.pk,
                            "variant_id": variant.pk,
                            "name": variant.product.name,
                            "requested": item.quantity,
                            "available": available if sellable else 0,
                        }
                    )
            if problems:
                raise ServiceError(
                    "stock_changed",
                    "Ba'zi mahsulotlar miqdori o'zgardi. Savatni tekshirib, qayta urinib ko'ring.",
                    details={"items": problems},
                    status_code=409,
                )

            subtotal = sum(item.variant.price * item.quantity for item in items)
            if delivery_method == DeliveryMethod.DELIVERY:
                delivery_fee = store.delivery_fee
            else:
                delivery_fee = 0
            order = Order.objects.create(
                number=_generate_number(),
                customer=customer,
                customer_name=customer_name.strip(),
                phone=phone,
                delivery_method=delivery_method,
                address=address.strip() if delivery_method == DeliveryMethod.DELIVERY else "",
                customer_note=note.strip(),
                subtotal=subtotal,
                delivery_fee=delivery_fee,
                total=subtotal + (delivery_fee or 0),
                items_count=sum(item.quantity for item in items),
                idempotency_key=idempotency_key,
                language=language,
            )

            order_items = []
            for item in items:
                variant = item.variant
                values = sorted(variant.values.all(), key=lambda v: (v.attribute.sort_order, v.attribute_id))
                order_items.append(
                    OrderItem(
                        order=order,
                        product=variant.product,
                        variant=variant,
                        product_name=variant.product.name,
                        product_slug=variant.product.slug,
                        variant_label=variant.label(),
                        sku=variant.sku,
                        attributes=[{"name": v.attribute.name, "value": v.value} for v in values],
                        condition=variant.condition,
                        warranty_months=variant.warranty_months,
                        image=_image_snapshot(variant),
                        unit_price=variant.price,
                        quantity=item.quantity,
                        line_total=variant.price * item.quantity,
                    )
                )
                apply_movement(inventories[variant.pk], -item.quantity, StockMovement.Reason.ORDER, order=order)
            OrderItem.objects.bulk_create(order_items)
            OrderStatusEvent.objects.create(order=order, to_status=OrderStatus.NEW, by_customer=True)

            cart.items.all().delete()
            customer.full_name = order.customer_name
            customer.phone = phone
            update_fields = ["full_name", "phone"]
            if order.address:
                customer.default_address = order.address
                update_fields.append("default_address")
            customer.save(update_fields=update_fields)

            transaction.on_commit(lambda: notifications.enqueue_order_created(order))
    except IntegrityError:
        # Lost a race on the idempotency constraint: the other request created the order.
        existing = Order.objects.filter(customer=customer, idempotency_key=idempotency_key).first()
        if existing:
            return existing, False
        raise

    logger.info("Order created", extra={"order": order.number, "total": order.total})
    return order, True


@transaction.atomic
def change_status(
    order: Order, new_status: str, *, actor=None, by_customer=False, note="", cancel_reason="", only_from=None
):
    order = Order.objects.select_for_update().get(pk=order.pk)
    if only_from and order.status not in only_from:
        raise ServiceError(
            "cannot_cancel",
            "Buyurtma allaqachon tasdiqlangan. Bekor qilish uchun qo'llab-quvvatlash xizmatiga yozing.",
            status_code=409,
        )
    if new_status not in OrderStatus.values:
        raise ServiceError("invalid_status", "Noma'lum holat.")
    if not order.can_transition_to(new_status):
        raise ServiceError(
            "invalid_transition",
            f"Buyurtmani «{order.get_status_display()}» holatidan «{OrderStatus(new_status).label}» holatiga o'tkazib bo'lmaydi.",
            status_code=409,
        )

    previous = order.status
    if new_status == OrderStatus.CANCELLED:
        items = [item for item in order.items.all() if item.variant_id]
        inventories = lock_inventories([item.variant_id for item in items])
        for item in items:
            inventory = inventories.get(item.variant_id)
            if inventory:
                apply_movement(
                    inventory, item.quantity, StockMovement.Reason.ORDER_CANCELLED, order=order, actor=actor
                )
        order.cancel_reason = cancel_reason.strip()[:300]

    order.status = new_status
    order.save(update_fields=["status", "cancel_reason", "updated_at"])
    OrderStatusEvent.objects.create(
        order=order, from_status=previous, to_status=new_status, actor=actor, by_customer=by_customer, note=note[:300]
    )
    transaction.on_commit(lambda: notifications.enqueue_status_changed(order))
    logger.info("Order status changed", extra={"order": order.number, "from": previous, "to": new_status})
    return order


def cancel_by_customer(order: Order, reason: str = "") -> Order:
    """Customers may cancel only while the order is still NEW (checked under the row lock)."""
    return change_status(
        order,
        OrderStatus.CANCELLED,
        by_customer=True,
        cancel_reason=reason or "Mijoz bekor qildi",
        only_from=(OrderStatus.NEW,),
    )
