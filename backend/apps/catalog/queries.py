from django.db.models import Count, Exists, F, IntegerField, OuterRef, Prefetch, Subquery, Sum, Value
from django.db.models.functions import Coalesce

from apps.orders.models import OrderItem, OrderStatus

from .models import Category, Product, ProductImage, ProductVariant


def _active_variants(outer="pk"):
    return ProductVariant.objects.filter(product=OuterRef(outer), is_active=True)


def sold_subquery():
    return Subquery(
        OrderItem.objects.filter(product=OuterRef("pk"))
        .exclude(order__status=OrderStatus.CANCELLED)
        .values("product")
        .annotate(total=Sum("quantity"))
        .values("total")[:1],
        output_field=IntegerField(),
    )


def public_variants():
    return (
        ProductVariant.objects.filter(is_active=True)
        .select_related("inventory")
        .prefetch_related("values__attribute")
        .order_by("sort_order", "price", "id")
    )


def public_products():
    """Active products that have at least one active variant, annotated for cards."""
    cheapest = _active_variants().order_by("price", "id")
    stock = (
        _active_variants()
        .values("product")
        .annotate(total=Sum("inventory__quantity"))
        .values("total")[:1]
    )
    return (
        Product.objects.filter(is_active=True, category__is_active=True)
        .annotate(
            min_price=Subquery(cheapest.values("price")[:1]),
            min_compare_at=Subquery(cheapest.values("compare_at_price")[:1]),
            stock_total=Coalesce(Subquery(stock, output_field=IntegerField()), Value(0)),
            sold=Coalesce(sold_subquery(), Value(0)),
            has_discount=Exists(_active_variants().filter(compare_at_price__gt=F("price"))),
        )
        .filter(min_price__isnull=False)
        .select_related("category")
        .prefetch_related(
            Prefetch("images", queryset=ProductImage.objects.order_by("sort_order", "id")),
            Prefetch("variants", queryset=public_variants(), to_attr="active_variants"),
        )
    )


def public_categories():
    first_image = (
        ProductImage.objects.filter(product__category=OuterRef("pk"), product__is_active=True)
        .order_by("product__sort_order", "-product__created_at", "sort_order", "id")
        .values("thumbnail")[:1]
    )
    product_count = (
        Product.objects.filter(category=OuterRef("pk"), is_active=True)
        .filter(Exists(_active_variants()))
        .values("category")
        .annotate(n=Count("pk"))
        .values("n")[:1]
    )
    return Category.objects.filter(is_active=True).annotate(
        fallback_image=Subquery(first_image),
        product_count=Coalesce(Subquery(product_count, output_field=IntegerField()), Value(0)),
    )


def in_stock_filter():
    return Exists(_active_variants().filter(inventory__quantity__gt=0))


def condition_filter(condition: str):
    return Exists(_active_variants().filter(condition=condition))


def attribute_value_filter(value_ids):
    return Exists(_active_variants().filter(values__in=value_ids))

