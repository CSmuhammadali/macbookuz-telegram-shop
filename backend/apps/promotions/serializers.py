from rest_framework import serializers

from apps.core.i18n import get_language, localized

from .models import Banner


class BannerSerializer(serializers.ModelSerializer):
    eyebrow = serializers.SerializerMethodField()
    title = serializers.SerializerMethodField()
    subtitle = serializers.SerializerMethodField()
    cta_label = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()
    link = serializers.SerializerMethodField()

    class Meta:
        model = Banner
        fields = ["id", "eyebrow", "title", "subtitle", "cta_label", "image", "theme", "link"]

    def _lang(self):
        return get_language(self.context.get("request"))

    def get_eyebrow(self, obj):
        return localized(obj, "eyebrow", self._lang())

    def get_title(self, obj):
        return localized(obj, "title", self._lang())

    def get_subtitle(self, obj):
        return localized(obj, "subtitle", self._lang())

    def get_cta_label(self, obj):
        return localized(obj, "cta_label", self._lang())

    def get_image(self, obj):
        return obj.image.url if obj.image else None

    def get_link(self, obj):
        if obj.link_type == Banner.LinkType.PRODUCT and obj.product and obj.product.is_active:
            return {"type": "product", "slug": obj.product.slug}
        if obj.link_type == Banner.LinkType.CATEGORY and obj.category and obj.category.is_active:
            return {"type": "category", "slug": obj.category.slug}
        if obj.link_type == Banner.LinkType.URL and obj.url:
            return {"type": "url", "url": obj.url}
        return None
