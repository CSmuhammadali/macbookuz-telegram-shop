from django.db import transaction

from apps.catalog.models import ProductVariant
from apps.core.exceptions import ServiceError
from apps.core.models import StoreSettings
from apps.inventory.models import Inventory

from .models import Cart, CartItem


def get_cart(customer) -> Cart:
    cart, _ = Cart.objects.get_or_create(customer=customer)
    return cart


def cart_items_queryset(cart: Cart):
    return (
        cart.items.select_related("variant__product__category", "variant__inventory")
        .prefetch_related("variant__values__attribute", "variant__product__images")
        .order_by("added_at", "id")
    )


def _available(variant: ProductVariant) -> int:
    try:
        return variant.inventory.quantity
    except Inventory.DoesNotExist:
        return 0


def _validate_quantity(variant: ProductVariant, quantity: int) -> None:
    if not (variant.is_active and variant.product.is_active and variant.product.category.is_active):
        raise ServiceError("variant_unavailable", "Bu mahsulot hozir sotuvda emas.")
    limit = StoreSettings.load().max_quantity_per_item
    if quantity > limit:
        raise ServiceError("quantity_limit", f"Bitta mahsulotdan ko'pi bilan {limit} dona buyurtma qilish mumkin.")
    available = _available(variant)
    if available <= 0:
        raise ServiceError("out_of_stock", "Afsuski, bu mahsulot omborda qolmagan.")
    if quantity > available:
        raise ServiceError(
            "insufficient_stock",
            f"Omborda faqat {available} dona mavjud.",
            details={"available": available},
        )


def _get_variant(variant_id: int) -> ProductVariant:
    try:
        return ProductVariant.objects.select_related("product__category", "inventory").get(pk=variant_id)
    except ProductVariant.DoesNotExist as exc:
        raise ServiceError("variant_not_found", "Mahsulot topilmadi.", status_code=404) from exc


@transaction.atomic
def add_item(customer, variant_id: int, quantity: int) -> CartItem:
    if quantity < 1:
        raise ServiceError("invalid_quantity", "Miqdor kamida 1 bo'lishi kerak.")
    cart = Cart.objects.select_for_update().get(pk=get_cart(customer).pk)
    variant = _get_variant(variant_id)
    item = CartItem.objects.filter(cart=cart, variant=variant).first()
    new_quantity = (item.quantity if item else 0) + quantity
    _validate_quantity(variant, new_quantity)
    if item:
        item.quantity = new_quantity
        item.save(update_fields=["quantity"])
    else:
        item = CartItem.objects.create(cart=cart, variant=variant, quantity=new_quantity)
    cart.save(update_fields=["updated_at"])
    return item


@transaction.atomic
def update_item(customer, item_id: int, quantity: int) -> CartItem:
    if quantity < 1:
        raise ServiceError("invalid_quantity", "Miqdor kamida 1 bo'lishi kerak.")
    item = _get_item(customer, item_id)
    _validate_quantity(item.variant, quantity)
    item.quantity = quantity
    item.save(update_fields=["quantity"])
    return item


def remove_item(customer, item_id: int) -> None:
    _get_item(customer, item_id).delete()


def clear(customer) -> None:
    CartItem.objects.filter(cart__customer=customer).delete()


def _get_item(customer, item_id: int) -> CartItem:
    item = (
        CartItem.objects.select_related("variant__product__category", "variant__inventory")
        .filter(cart__customer=customer, pk=item_id)
        .first()
    )
    if item is None:
        raise ServiceError("cart_item_not_found", "Savatda bunday mahsulot yo'q.", status_code=404)
    return item
