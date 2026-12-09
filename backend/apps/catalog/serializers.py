"""Customer-facing (public) catalog serializers."""

from rest_framework import serializers

from apps.core.i18n import get_language, localized
from apps.core.models import StoreSettings
from apps.inventory.services import inventory_status, stock_status

from .models import Category, Product, ProductImage, ProductVariant


def file_url(field) -> str | None:
    return field.url if field else None


class LangMixin:
    @property
    def lang(self) -> str:
        if "lang" not in self.context:
            self.context["lang"] = get_language(self.context.get("request"))
        return self.context["lang"]


class CategorySerializer(LangMixin, serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()
    product_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = ["id", "slug", "name", "description", "image", "product_count"]

    def get_name(self, obj):
        return localized(obj, "name", self.lang)

    def get_description(self, obj):
        return localized(obj, "description", self.lang)

    def get_image(self, obj):
        if obj.image:
            return obj.image.url
        fallback = getattr(obj, "fallback_image", None)
        if fallback:
            return obj.image.storage.url(fallback)
        return None


class ImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    thumb = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ["id", "url", "thumb", "alt", "width", "height", "color_value_id"]

    def get_url(self, obj):
        return file_url(obj.image)

    def get_thumb(self, obj):
        return file_url(obj.thumbnail) or file_url(obj.image)


def _default_variant(variants):
    if not variants:
        return None
    return next((v for v in variants if v.is_default), None) or min(variants, key=lambda v: (v.price, v.pk))


def _card_variants(product):
    variants = getattr(product, "active_variants", None)
    if variants is None:
        variants = [v for v in product.variants.all() if v.is_active]
    return variants


class ProductCardSerializer(LangMixin, serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    subtitle = serializers.SerializerMethodField()
    category = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()
    price = serializers.SerializerMethodField()
    compare_at_price = serializers.SerializerMethodField()
    discount_percent = serializers.SerializerMethodField()
    stock_status = serializers.SerializerMethodField()
    config = serializers.SerializerMethodField()
    variants_count = serializers.SerializerMethodField()
    conditions = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id", "slug", "name", "subtitle", "category", "image", "price", "compare_at_price",
            "discount_percent", "stock_status", "config", "variants_count", "conditions",
            "is_new", "is_hit", "is_featured", "is_demo",
        ]

    def get_name(self, obj):
        return localized(obj, "name", self.lang)

    def get_subtitle(self, obj):
        return localized(obj, "subtitle", self.lang)

    def get_category(self, obj):
        return {"id": obj.category_id, "slug": obj.category.slug, "name": localized(obj.category, "name", self.lang)}

    def get_image(self, obj):
        images = list(obj.images.all())
        if not images:
            return None
        return ImageSerializer(images[0]).data

    def get_price(self, obj):
        if hasattr(obj, "min_price"):
            return obj.min_price
        variant = _default_variant(_card_variants(obj))
        return variant.price if variant else None

    def get_compare_at_price(self, obj):
        value = getattr(obj, "min_compare_at", None)
        price = self.get_price(obj)
        return value if value and price and value > price else None

    def get_discount_percent(self, obj):
        compare = self.get_compare_at_price(obj)
        price = self.get_price(obj)
        return round((compare - price) * 100 / compare) if compare and price else 0

    def get_stock_status(self, obj):
        if hasattr(obj, "stock_total"):
            return stock_status(obj.stock_total)
        variants = _card_variants(obj)
        total = sum(getattr(getattr(v, "inventory", None), "quantity", 0) for v in variants)
        return stock_status(total)

    def get_config(self, obj):
        variant = _default_variant(_card_variants(obj))
        return variant.label(self.lang) if variant else ""

    def get_variants_count(self, obj):
        return len(_card_variants(obj))

    def get_conditions(self, obj):
        return sorted({v.condition for v in _card_variants(obj)})


class VariantSerializer(LangMixin, serializers.ModelSerializer):
    value_ids = serializers.SerializerMethodField()
    stock_status = serializers.SerializerMethodField()
    max_quantity = serializers.SerializerMethodField()
    label = serializers.SerializerMethodField()
    discount_percent = serializers.IntegerField(read_only=True)

    class Meta:
        model = ProductVariant
        fields = [
            "id", "sku", "label", "price", "compare_at_price", "discount_percent", "condition",
            "warranty_months", "value_ids", "stock_status", "max_quantity", "is_default",
        ]

    def get_value_ids(self, obj):
        return [v.pk for v in obj.values.all()]

    def get_stock_status(self, obj):
        return inventory_status(getattr(obj, "inventory", None))

    def get_max_quantity(self, obj):
        inventory = getattr(obj, "inventory", None)
        available = inventory.quantity if inventory else 0
        return max(0, min(available, StoreSettings.load().max_quantity_per_item))

    def get_label(self, obj):
        return obj.label(self.lang)


class ProductDetailSerializer(ProductCardSerializer):
    description = serializers.SerializerMethodField()
    specs = serializers.JSONField(read_only=True)
    images = ImageSerializer(many=True, read_only=True)
    variants = serializers.SerializerMethodField()
    attributes = serializers.SerializerMethodField()
    default_variant_id = serializers.SerializerMethodField()

    class Meta(ProductCardSerializer.Meta):
        fields = ProductCardSerializer.Meta.fields + [
            "description", "specs", "images", "variants", "attributes", "default_variant_id",
        ]

    def get_description(self, obj):
        return localized(obj, "description", self.lang)

    def get_variants(self, obj):
        return VariantSerializer(_card_variants(obj), many=True, context=self.context).data

    def get_default_variant_id(self, obj):
        variants = _card_variants(obj)
        in_stock = [v for v in variants if getattr(getattr(v, "inventory", None), "quantity", 0) > 0]
        preferred = next((v for v in variants if v.is_default and v in in_stock), None)
        chosen = preferred or _default_variant(in_stock) or _default_variant(variants)
        return chosen.pk if chosen else None

    def get_attributes(self, obj):
        """Attributes that actually vary (or exist) across this product's variants."""
        groups: dict[int, dict] = {}
        for variant in _card_variants(obj):
            for value in variant.values.all():
                attribute = value.attribute
                group = groups.setdefault(
                    attribute.pk,
                    {
                        "id": attribute.pk,
                        "code": attribute.code,
                        "name": localized(attribute, "name", self.lang),
                        "kind": attribute.kind,
                        "sort_order": attribute.sort_order,
                        "values": {},
                    },
                )
                group["values"][value.pk] = {
                    "id": value.pk,
                    "value": localized(value, "value", self.lang),
                    "color_hex": value.color_hex,
                    "sort_order": value.sort_order,
                }
        result = []
        for group in sorted(groups.values(), key=lambda g: (g["sort_order"], g["id"])):
            group["values"] = sorted(group["values"].values(), key=lambda v: (v["sort_order"], v["id"]))
            result.append(group)
        return result
