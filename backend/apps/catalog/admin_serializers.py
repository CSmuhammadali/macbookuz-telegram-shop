import secrets

from django.db import transaction
from django.utils.text import slugify
from rest_framework import serializers

from apps.inventory.models import Inventory
from apps.inventory.services import inventory_status, set_stock

from .models import Attribute, AttributeValue, Category, Product, ProductImage, ProductVariant

_UZ_TRANSLIT = str.maketrans({"ʻ": "", "ʼ": "", "'": "", "‘": "", "’": "", "`": ""})


def make_slug(text: str, model, instance=None) -> str:
    base = slugify(text.translate(_UZ_TRANSLIT))[:120] or "item"
    slug, n = base, 2
    qs = model.objects.all()
    if instance is not None and instance.pk:
        qs = qs.exclude(pk=instance.pk)
    while qs.filter(slug=slug).exists():
        slug = f"{base}-{n}"
        n += 1
    return slug


def validate_specs(value):
    if not isinstance(value, list) or len(value) > 30:
        raise serializers.ValidationError("Xususiyatlar ro'yxat ko'rinishida bo'lishi kerak.")
    clean = []
    for group in value:
        if not isinstance(group, dict):
            raise serializers.ValidationError("Noto'g'ri format.")
        items = group.get("items", [])
        if not isinstance(items, list) or len(items) > 60:
            raise serializers.ValidationError("Noto'g'ri format.")
        clean_items = []
        for item in items:
            if not isinstance(item, dict):
                raise serializers.ValidationError("Noto'g'ri format.")
            label = str(item.get("label", "")).strip()[:80]
            val = str(item.get("value", "")).strip()[:300]
            if label and val:
                clean_items.append({"label": label, "value": val})
        title = str(group.get("title", "")).strip()[:80]
        if clean_items:
            clean.append({"title": title, "items": clean_items})
    return clean


class CategoryAdminSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    product_count = serializers.IntegerField(read_only=True, default=0)
    slug = serializers.SlugField(required=False, allow_blank=True, max_length=140)

    class Meta:
        model = Category
        fields = [
            "id", "name", "name_ru", "slug", "description", "description_ru", "image", "sort_order",
            "is_active", "product_count", "created_at", "updated_at",
        ]
        read_only_fields = ["sort_order", "created_at", "updated_at"]

    def get_image(self, obj):
        return obj.image.url if obj.image else None

    def validate_slug(self, value):
        if value and Category.objects.exclude(pk=getattr(self.instance, "pk", None)).filter(slug=value).exists():
            raise serializers.ValidationError("Bu slug band.")
        return value

    def create(self, validated_data):
        if not validated_data.get("slug"):
            validated_data["slug"] = make_slug(validated_data["name"], Category)
        last = Category.objects.order_by("-sort_order").values_list("sort_order", flat=True).first() or 0
        validated_data["sort_order"] = last + 1
        return super().create(validated_data)

    def update(self, instance, validated_data):
        if "slug" in validated_data and not validated_data["slug"]:
            validated_data["slug"] = make_slug(validated_data.get("name", instance.name), Category, instance)
        return super().update(instance, validated_data)


class AttributeValueAdminSerializer(serializers.ModelSerializer):
    variants_count = serializers.SerializerMethodField()

    class Meta:
        model = AttributeValue
        fields = ["id", "attribute", "value", "value_ru", "color_hex", "sort_order", "variants_count"]
        read_only_fields = ["attribute"]

    def get_variants_count(self, obj):
        return obj.variants.count()

    def validate_value(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Qiymat bo'sh bo'lmasligi kerak.")
        return value


class AttributeAdminSerializer(serializers.ModelSerializer):
    values = AttributeValueAdminSerializer(many=True, read_only=True)
    code = serializers.SlugField(required=False, allow_blank=True, max_length=40)

    class Meta:
        model = Attribute
        fields = ["id", "code", "name", "name_ru", "kind", "sort_order", "is_filterable", "values"]

    def validate(self, attrs):
        code = attrs.get("code") or (None if self.instance else slugify(attrs.get("name", ""))[:40])
        if code is not None:
            if not code:
                raise serializers.ValidationError({"code": ["Kod kiriting (lotin harflarida)."]})
            if Attribute.objects.exclude(pk=getattr(self.instance, "pk", None)).filter(code=code).exists():
                raise serializers.ValidationError({"code": ["Bu kod band."]})
            attrs["code"] = code
        return attrs


class ImageAdminSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    thumb = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ["id", "url", "thumb", "alt", "color_value", "width", "height", "sort_order"]
        read_only_fields = ["width", "height", "sort_order"]

    def get_url(self, obj):
        return obj.image.url if obj.image else None

    def get_thumb(self, obj):
        return (obj.thumbnail or obj.image).url if (obj.thumbnail or obj.image) else None

    def validate_color_value(self, value):
        if value and value.attribute.kind != Attribute.Kind.COLOR:
            raise serializers.ValidationError("Faqat rang qiymatini tanlash mumkin.")
        return value


class VariantAdminSerializer(serializers.ModelSerializer):
    value_ids = serializers.PrimaryKeyRelatedField(
        source="values", many=True, queryset=AttributeValue.objects.select_related("attribute"), required=False
    )
    stock = serializers.IntegerField(min_value=0, max_value=1_000_000, write_only=True, required=False)
    quantity = serializers.SerializerMethodField()
    low_stock_threshold = serializers.IntegerField(min_value=0, required=False, allow_null=True, write_only=True)
    threshold = serializers.SerializerMethodField()
    stock_status = serializers.SerializerMethodField()
    label = serializers.SerializerMethodField()
    sku = serializers.CharField(max_length=64, required=False, allow_blank=True)
    discount_percent = serializers.IntegerField(read_only=True)

    class Meta:
        model = ProductVariant
        fields = [
            "id", "product", "sku", "label", "value_ids", "condition", "warranty_months", "price",
            "compare_at_price", "discount_percent", "is_active", "is_default", "sort_order", "stock",
            "quantity", "low_stock_threshold", "threshold", "stock_status", "created_at", "updated_at",
        ]
        read_only_fields = ["product", "created_at", "updated_at"]

    def _inventory(self, obj):
        try:
            return obj.inventory
        except Inventory.DoesNotExist:
            return None

    def get_quantity(self, obj):
        inv = self._inventory(obj)
        return inv.quantity if inv else 0

    def get_threshold(self, obj):
        inv = self._inventory(obj)
        return inv.low_stock_threshold if inv else None

    def get_stock_status(self, obj):
        return inventory_status(self._inventory(obj))

    def get_label(self, obj):
        return obj.label()

    def validate_price(self, value):
        if value <= 0:
            raise serializers.ValidationError("Narx 0 dan katta bo'lishi kerak.")
        return value

    def validate_sku(self, value):
        value = value.strip().upper()
        if value and ProductVariant.objects.exclude(pk=getattr(self.instance, "pk", None)).filter(sku=value).exists():
            raise serializers.ValidationError("Bu SKU boshqa variantda ishlatilgan.")
        return value

    def validate(self, attrs):
        price = attrs.get("price", getattr(self.instance, "price", None))
        compare = attrs.get("compare_at_price", getattr(self.instance, "compare_at_price", None))
        if compare is not None and price is not None and compare <= price:
            raise serializers.ValidationError({"compare_at_price": ["Eski narx joriy narxdan katta bo'lishi kerak."]})
        if "values" in attrs:
            seen = set()
            for value in attrs["values"]:
                if value.attribute_id in seen:
                    raise serializers.ValidationError(
                        {"value_ids": [f"«{value.attribute.name}» uchun faqat bitta qiymat tanlang."]}
                    )
                seen.add(value.attribute_id)
        product = self.context.get("product") or getattr(self.instance, "product", None)
        if product is not None:
            values = attrs.get("values", list(self.instance.values.all()) if self.instance else [])
            condition = attrs.get("condition", getattr(self.instance, "condition", ProductVariant.Condition.NEW))
            warranty = attrs.get("warranty_months", getattr(self.instance, "warranty_months", 0))
            signature = (frozenset(v.pk for v in values), condition, warranty)
            others = product.variants.exclude(pk=getattr(self.instance, "pk", None)).prefetch_related("values")
            for other in others:
                if (frozenset(v.pk for v in other.values.all()), other.condition, other.warranty_months) == signature:
                    raise serializers.ValidationError(
                        {"value_ids": [f"Bunday konfiguratsiya allaqachon mavjud (SKU {other.sku})."]}
                    )
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        product = self.context["product"]
        values = validated_data.pop("values", [])
        stock = validated_data.pop("stock", 0)
        threshold = validated_data.pop("low_stock_threshold", None)
        if not validated_data.get("sku"):
            validated_data["sku"] = self._generate_sku(product)
        if not product.variants.exists():
            validated_data["is_default"] = True
        variant = ProductVariant.objects.create(product=product, **validated_data)
        variant.values.set(values)
        Inventory.objects.create(variant=variant, quantity=0, low_stock_threshold=threshold)
        if stock:
            set_stock(variant, stock, actor=self.context.get("actor"), note="Boshlang'ich zaxira")
        self._enforce_single_default(variant)
        return variant

    @transaction.atomic
    def update(self, instance, validated_data):
        values = validated_data.pop("values", None)
        stock = validated_data.pop("stock", None)
        threshold_given = "low_stock_threshold" in validated_data
        threshold = validated_data.pop("low_stock_threshold", None)
        if "sku" in validated_data and not validated_data["sku"]:
            validated_data.pop("sku")
        instance = super().update(instance, validated_data)
        if values is not None:
            instance.values.set(values)
        inventory, _ = Inventory.objects.get_or_create(variant=instance)
        if threshold_given:
            inventory.low_stock_threshold = threshold
            inventory.save(update_fields=["low_stock_threshold", "updated_at"])
        if stock is not None:
            set_stock(instance, stock, actor=self.context.get("actor"), note="Panel orqali o'zgartirildi")
        self._enforce_single_default(instance)
        return instance

    def _enforce_single_default(self, variant):
        if variant.is_default:
            ProductVariant.objects.filter(product=variant.product).exclude(pk=variant.pk).update(is_default=False)

    @staticmethod
    def _generate_sku(product) -> str:
        base = slugify(product.name).upper().replace("-", "")[:12] or "SKU"
        while True:
            sku = f"{base}-{secrets.token_hex(2).upper()}"
            if not ProductVariant.objects.filter(sku=sku).exists():
                return sku


class ProductListAdminSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    image = serializers.SerializerMethodField()
    price_min = serializers.IntegerField(read_only=True)
    price_max = serializers.IntegerField(read_only=True)
    stock_total = serializers.IntegerField(read_only=True)
    variants_count = serializers.IntegerField(read_only=True)
    sold = serializers.IntegerField(read_only=True)

    class Meta:
        model = Product
        fields = [
            "id", "name", "slug", "category", "category_name", "image", "price_min", "price_max",
            "stock_total", "variants_count", "sold", "is_active", "is_featured", "is_new", "is_hit",
            "is_demo", "updated_at",
        ]

    def get_image(self, obj):
        images = list(obj.images.all())
        if not images:
            return None
        first = images[0]
        return (first.thumbnail or first.image).url


class ProductAdminSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True, max_length=220)
    specs = serializers.JSONField(required=False)
    images = ImageAdminSerializer(many=True, read_only=True)
    variants = VariantAdminSerializer(many=True, read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = Product
        fields = [
            "id", "category", "category_name", "name", "name_ru", "slug", "subtitle", "subtitle_ru",
            "description", "description_ru", "specs", "is_active", "is_featured", "is_new", "is_hit",
            "is_demo", "sort_order", "images", "variants", "created_at", "updated_at",
        ]
        read_only_fields = ["is_demo", "created_at", "updated_at"]

    def validate_slug(self, value):
        if value and Product.objects.exclude(pk=getattr(self.instance, "pk", None)).filter(slug=value).exists():
            raise serializers.ValidationError("Bu slug band.")
        return value

    def validate_specs(self, value):
        return validate_specs(value)

    def create(self, validated_data):
        if not validated_data.get("slug"):
            validated_data["slug"] = make_slug(validated_data["name"], Product)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        if "slug" in validated_data and not validated_data["slug"]:
            validated_data["slug"] = make_slug(validated_data.get("name", instance.name), Product, instance)
        return super().update(instance, validated_data)
