from rest_framework import serializers

from apps.catalog.serializers import ImageSerializer
from apps.core.i18n import get_language, localized
from apps.core.models import StoreSettings
from apps.inventory.services import inventory_status


def _line_image(variant):
    images = list(variant.product.images.all())
    if not images:
        return None
    color_ids = {v.pk for v in variant.values.all() if v.attribute.kind == "COLOR"}
    chosen = next((img for img in images if img.color_value_id in color_ids), images[0])
    return ImageSerializer(chosen).data


def serialize_cart(items, request) -> dict:
    lang = get_language(request)
    store = StoreSettings.load()
    lines = []
    subtotal = 0
    count = 0
    has_problems = False
    for item in items:
        variant = item.variant
        product = variant.product
        inventory = getattr(variant, "inventory", None)
        available = inventory.quantity if inventory else 0
        sellable = variant.is_active and product.is_active and product.category.is_active
        problem = None
        if not sellable:
            problem = "unavailable"
        elif available <= 0:
            problem = "out_of_stock"
        elif item.quantity > available:
            problem = "insufficient_stock"
        has_problems = has_problems or problem is not None
        line_total = variant.price * item.quantity
        if problem is None:
            subtotal += line_total
            count += item.quantity
        lines.append(
            {
                "id": item.pk,
                "quantity": item.quantity,
                "line_total": line_total,
                "problem": problem,
                "available": available if sellable else 0,
                "max_quantity": max(0, min(available, store.max_quantity_per_item)) if sellable else 0,
                "product": {
                    "id": product.pk,
                    "slug": product.slug,
                    "name": localized(product, "name", lang),
                    "image": _line_image(variant),
                },
                "variant": {
                    "id": variant.pk,
                    "sku": variant.sku,
                    "label": variant.label(lang),
                    "price": variant.price,
                    "compare_at_price": variant.compare_at_price,
                    "condition": variant.condition,
                    "warranty_months": variant.warranty_months,
                    "stock_status": inventory_status(inventory),
                },
            }
        )
    return {"items": lines, "count": count, "subtotal": subtotal, "has_problems": has_problems}


class AddItemSerializer(serializers.Serializer):
    variant_id = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1, max_value=100, default=1)


class UpdateItemSerializer(serializers.Serializer):
    quantity = serializers.IntegerField(min_value=1, max_value=100)
