from django.core.validators import RegexValidator
from django.db import models
from django.db.models import Q

hex_color = RegexValidator(r"^#[0-9A-Fa-f]{6}$", "Rang #RRGGBB formatida bo'lishi kerak.")


class Category(models.Model):
    name = models.CharField(max_length=120)
    name_ru = models.CharField(max_length=120, blank=True)
    slug = models.SlugField(max_length=140, unique=True)
    description = models.CharField(max_length=300, blank=True)
    description_ru = models.CharField(max_length=300, blank=True)
    image = models.ImageField(upload_to="categories/", blank=True)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "id"]
        verbose_name_plural = "categories"

    def __str__(self) -> str:
        return self.name


class Attribute(models.Model):
    """A configurable dimension such as Chip, RAM, SSD or Color.

    New attributes are created from the dashboard; nothing about MacBooks (or
    any product type) is hardcoded.
    """

    class Kind(models.TextChoices):
        TEXT = "TEXT", "Text"
        COLOR = "COLOR", "Color"

    code = models.SlugField(max_length=40, unique=True)
    name = models.CharField(max_length=80)
    name_ru = models.CharField(max_length=80, blank=True)
    kind = models.CharField(max_length=8, choices=Kind.choices, default=Kind.TEXT)
    sort_order = models.PositiveIntegerField(default=0)
    is_filterable = models.BooleanField(default=False)

    class Meta:
        ordering = ["sort_order", "id"]

    def __str__(self) -> str:
        return self.name


class AttributeValue(models.Model):
    attribute = models.ForeignKey(Attribute, on_delete=models.CASCADE, related_name="values")
    value = models.CharField(max_length=80)
    value_ru = models.CharField(max_length=80, blank=True)
    color_hex = models.CharField(max_length=7, blank=True, validators=[hex_color])
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["attribute__sort_order", "sort_order", "id"]
        constraints = [models.UniqueConstraint(fields=["attribute", "value"], name="uniq_attribute_value")]

    def __str__(self) -> str:
        return f"{self.attribute.name}: {self.value}"


class Product(models.Model):
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="products")
    name = models.CharField(max_length=200)
    name_ru = models.CharField(max_length=200, blank=True)
    slug = models.SlugField(max_length=220, unique=True)
    subtitle = models.CharField(max_length=200, blank=True, help_text="Short line under the name")
    subtitle_ru = models.CharField(max_length=200, blank=True)
    description = models.TextField(blank=True)
    description_ru = models.TextField(blank=True)
    # [{"title": "Ekran", "items": [{"label": "Diagonal", "value": "14.2\""}]}]
    specs = models.JSONField(default=list, blank=True)

    is_active = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False)
    is_new = models.BooleanField(default=False)
    is_hit = models.BooleanField(default=False, help_text="Shown in the popular section")
    is_demo = models.BooleanField(default=False, help_text="Sample product created by seed_demo")
    sort_order = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "-created_at"]
        indexes = [models.Index(fields=["is_active", "category"]), models.Index(fields=["-created_at"])]

    def __str__(self) -> str:
        return self.name


class ProductVariant(models.Model):
    class Condition(models.TextChoices):
        NEW = "NEW", "Yangi"
        USED = "USED", "Ishlatilgan"

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="variants")
    sku = models.CharField(max_length=64, unique=True)
    values = models.ManyToManyField(AttributeValue, blank=True, related_name="variants")
    condition = models.CharField(max_length=8, choices=Condition.choices, default=Condition.NEW)
    warranty_months = models.PositiveSmallIntegerField(default=0)
    price = models.PositiveBigIntegerField()
    compare_at_price = models.PositiveBigIntegerField(null=True, blank=True, help_text="Old price, for discounts")
    is_active = models.BooleanField(default=True)
    is_default = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "price", "id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(compare_at_price__isnull=True) | Q(compare_at_price__gt=models.F("price")),
                name="variant_compare_price_gt_price",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.product.name} [{self.sku}]"

    @property
    def discount_percent(self) -> int:
        if self.compare_at_price and self.compare_at_price > self.price:
            return round((self.compare_at_price - self.price) * 100 / self.compare_at_price)
        return 0

    def label(self, lang: str = "uz") -> str:
        """Human-readable configuration, e.g. "M3 Pro · 18 GB · 512 GB · Space Black"."""
        parts = []
        for value in sorted(self.values.all(), key=lambda v: (v.attribute.sort_order, v.attribute_id)):
            parts.append((value.value_ru if lang == "ru" and value.value_ru else value.value))
        return " · ".join(parts)


class ProductImage(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField(upload_to="products/")
    thumbnail = models.ImageField(upload_to="products/", blank=True)
    alt = models.CharField(max_length=200, blank=True)
    # Optional link to a colour value so the gallery follows the selected colour.
    color_value = models.ForeignKey(
        AttributeValue, on_delete=models.SET_NULL, null=True, blank=True, related_name="images"
    )
    width = models.PositiveIntegerField(default=0)
    height = models.PositiveIntegerField(default=0)
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "id"]

    def delete(self, *args, **kwargs):
        storage_files = [f for f in (self.image, self.thumbnail) if f]
        result = super().delete(*args, **kwargs)
        for f in storage_files:
            f.storage.delete(f.name)
        return result
