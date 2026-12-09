from django.shortcuts import get_object_or_404
from rest_framework import generics, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.api import StaffMixin
from apps.core.exceptions import ServiceError
from apps.core.images import process_image
from apps.core.throttling import PrincipalScopedRateThrottle
from apps.staff import audit
from apps.staff.permissions import CATALOG_VIEW, PROMOTIONS_MANAGE

from .models import Banner

PERMS = {"SAFE": CATALOG_VIEW, "*": PROMOTIONS_MANAGE}


class BannerAdminSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    product_name = serializers.CharField(source="product.name", read_only=True, default="")
    category_name = serializers.CharField(source="category.name", read_only=True, default="")

    class Meta:
        model = Banner
        fields = [
            "id", "eyebrow", "eyebrow_ru", "title", "title_ru", "subtitle", "subtitle_ru", "cta_label",
            "cta_label_ru", "image", "theme", "link_type", "product", "product_name", "category", "category_name",
            "url", "is_active", "is_demo", "sort_order", "starts_at", "ends_at", "created_at", "updated_at",
        ]
        read_only_fields = ["is_demo", "created_at", "updated_at"]

    def get_image(self, obj):
        return obj.image.url if obj.image else None

    def validate_url(self, value):
        if value and not value.startswith("https://"):
            raise serializers.ValidationError("Havola https:// bilan boshlanishi kerak.")
        return value

    def validate(self, attrs):
        link_type = attrs.get("link_type", getattr(self.instance, "link_type", Banner.LinkType.NONE))
        required = {"PRODUCT": "product", "CATEGORY": "category", "URL": "url"}.get(link_type)
        if required and not attrs.get(required, getattr(self.instance, required, None)):
            raise serializers.ValidationError({required: ["Havola uchun qiymat tanlang."]})
        starts = attrs.get("starts_at", getattr(self.instance, "starts_at", None))
        ends = attrs.get("ends_at", getattr(self.instance, "ends_at", None))
        if starts and ends and ends <= starts:
            raise serializers.ValidationError({"ends_at": ["Tugash vaqti boshlanishdan keyin bo'lishi kerak."]})
        return attrs


class BannerList(StaffMixin, generics.ListCreateAPIView):
    serializer_class = BannerAdminSerializer
    required_permissions = PERMS
    pagination_class = None
    queryset = Banner.objects.select_related("product", "category").order_by("sort_order", "-created_at")

    def perform_create(self, serializer):
        banner = serializer.save()
        audit.record(self.request, "banner.created", banner, summary=banner.title)


class BannerDetail(StaffMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = BannerAdminSerializer
    required_permissions = PERMS
    queryset = Banner.objects.select_related("product", "category")

    def perform_update(self, serializer):
        banner = serializer.save()
        audit.record(self.request, "banner.updated", banner, summary=banner.title)

    def perform_destroy(self, instance):
        audit.record(self.request, "banner.deleted", instance, summary=instance.title)
        if instance.image:
            instance.image.delete(save=False)
        instance.delete()


class BannerImage(StaffMixin, APIView):
    required_permissions = PROMOTIONS_MANAGE
    throttle_classes = [PrincipalScopedRateThrottle]
    throttle_scope = "upload"

    def post(self, request, pk):
        banner = get_object_or_404(Banner, pk=pk)
        upload = request.FILES.get("image")
        if not upload:
            raise ServiceError("image_required", "Rasm faylini tanlang.")
        main, _, _ = process_image(upload, max_side=2000, thumb_side=None)
        if banner.image:
            banner.image.delete(save=False)
        banner.image.save(main.name, main, save=True)
        audit.record(request, "banner.image_updated", banner, summary=banner.title)
        return Response(BannerAdminSerializer(banner).data)

    def delete(self, request, pk):
        banner = get_object_or_404(Banner, pk=pk)
        if banner.image:
            banner.image.delete(save=True)
        return Response(BannerAdminSerializer(banner).data)
