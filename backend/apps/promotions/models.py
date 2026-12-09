from django.db import models
from django.db.models import Q
from django.utils import timezone


class BannerQuerySet(models.QuerySet):
    def live(self):
        now = timezone.now()
        return self.filter(is_active=True).filter(
            Q(starts_at__isnull=True) | Q(starts_at__lte=now), Q(ends_at__isnull=True) | Q(ends_at__gt=now)
        )


class Banner(models.Model):
    class Theme(models.TextChoices):
        LIGHT = "LIGHT", "Light"
        DARK = "DARK", "Dark"
        BRAND = "BRAND", "Brand red"

    class LinkType(models.TextChoices):
        NONE = "NONE", "No link"
        PRODUCT = "PRODUCT", "Product"
        CATEGORY = "CATEGORY", "Category"
        URL = "URL", "External URL"

    eyebrow = models.CharField(max_length=60, blank=True)
    eyebrow_ru = models.CharField(max_length=60, blank=True)
    title = models.CharField(max_length=120)
    title_ru = models.CharField(max_length=120, blank=True)
    subtitle = models.CharField(max_length=200, blank=True)
    subtitle_ru = models.CharField(max_length=200, blank=True)
    cta_label = models.CharField(max_length=40, blank=True)
    cta_label_ru = models.CharField(max_length=40, blank=True)
    image = models.ImageField(upload_to="banners/", blank=True)
    theme = models.CharField(max_length=8, choices=Theme.choices, default=Theme.DARK)

    link_type = models.CharField(max_length=10, choices=LinkType.choices, default=LinkType.NONE)
    product = models.ForeignKey("catalog.Product", on_delete=models.SET_NULL, null=True, blank=True)
    category = models.ForeignKey("catalog.Category", on_delete=models.SET_NULL, null=True, blank=True)
    url = models.URLField(blank=True)

    is_active = models.BooleanField(default=True)
    is_demo = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = BannerQuerySet.as_manager()

    class Meta:
        ordering = ["sort_order", "-created_at"]

    def __str__(self) -> str:
        return self.title
