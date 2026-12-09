from django.db import transaction
from django.db.models import Count, IntegerField, Max, OuterRef, Prefetch, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from rest_framework import generics, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.api import StaffMixin
from apps.core.exceptions import ServiceError
from apps.core.images import process_image
from apps.core.models import StoreSettings
from apps.core.throttling import PrincipalScopedRateThrottle
from apps.inventory.models import Inventory, StockMovement
from apps.inventory.services import set_stock
from apps.staff import audit
from apps.staff.permissions import CATALOG_MANAGE, CATALOG_VIEW, INVENTORY_MANAGE

from .admin_serializers import (
    AttributeAdminSerializer, AttributeValueAdminSerializer, CategoryAdminSerializer, ImageAdminSerializer,
    ProductAdminSerializer, ProductListAdminSerializer, VariantAdminSerializer,
)
from .models import Attribute, AttributeValue, Category, Product, ProductImage, ProductVariant
from .queries import sold_subquery

CATALOG_PERMS = {"SAFE": CATALOG_VIEW, "*": CATALOG_MANAGE}
MAX_IMAGES_PER_PRODUCT = 20


class ReorderSerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.IntegerField(min_value=1), max_length=500)


def _reorder(model, ids, **scope):
    objects = {obj.pk: obj for obj in model.objects.filter(pk__in=ids, **scope)}
    with transaction.atomic():
        for index, pk in enumerate(ids):
            if pk in objects:
                model.objects.filter(pk=pk).update(sort_order=index)


# ---------------------------------------------------------------- categories
class CategoryListCreate(StaffMixin, generics.ListCreateAPIView):
    serializer_class = CategoryAdminSerializer
    required_permissions = CATALOG_PERMS
    pagination_class = None

    def get_queryset(self):
        return Category.objects.annotate(product_count=Count("products")).order_by("sort_order", "id")

    def perform_create(self, serializer):
        category = serializer.save()
        audit.record(self.request, "category.created", category, summary=category.name)


class CategoryDetail(StaffMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CategoryAdminSerializer
    required_permissions = CATALOG_PERMS
    queryset = Category.objects.annotate(product_count=Count("products"))

    def perform_update(self, serializer):
        changes = audit.diff(serializer.instance, serializer.validated_data, ["name", "slug", "is_active"])
        category = serializer.save()
        audit.record(self.request, "category.updated", category, summary=category.name, changes=changes)

    def perform_destroy(self, instance):
        if instance.products.exists():
            raise ServiceError(
                "category_not_empty",
                "Bu kategoriyada mahsulotlar bor. Avval ularni boshqa kategoriyaga o'tkazing yoki kategoriyani o'chirib qo'ying (nofaol qiling).",
                status_code=409,
            )
        audit.record(self.request, "category.deleted", instance, summary=instance.name)
        if instance.image:
            instance.image.delete(save=False)
        instance.delete()


class CategoryReorder(StaffMixin, APIView):
    required_permissions = CATALOG_MANAGE

    def post(self, request):
        serializer = ReorderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        _reorder(Category, serializer.validated_data["ids"])
        audit.record(request, "category.reordered", summary="Kategoriyalar tartibi o'zgartirildi")
        return Response({"ok": True})


class CategoryImage(StaffMixin, APIView):
    required_permissions = CATALOG_MANAGE
    throttle_classes = [PrincipalScopedRateThrottle]
    throttle_scope = "upload"

    def post(self, request, pk):
        category = get_object_or_404(Category, pk=pk)
        upload = request.FILES.get("image")
        if not upload:
            raise ServiceError("image_required", "Rasm faylini tanlang.")
        main, _, _ = process_image(upload, max_side=1200, thumb_side=None)
        if category.image:
            category.image.delete(save=False)
        category.image.save(main.name, main, save=True)
        audit.record(request, "category.image_updated", category, summary=category.name)
        return Response(CategoryAdminSerializer(category).data)

    def delete(self, request, pk):
        category = get_object_or_404(Category, pk=pk)
        if category.image:
            category.image.delete(save=True)
        return Response(CategoryAdminSerializer(category).data)


# ---------------------------------------------------------------- attributes
class AttributeListCreate(StaffMixin, generics.ListCreateAPIView):
    serializer_class = AttributeAdminSerializer
    required_permissions = CATALOG_PERMS
    pagination_class = None

    def get_queryset(self):
        return Attribute.objects.prefetch_related(
            Prefetch("values", queryset=AttributeValue.objects.order_by("sort_order", "id"))
        )

    def perform_create(self, serializer):
        attribute = serializer.save()
        audit.record(self.request, "attribute.created", attribute, summary=attribute.name)


class AttributeDetail(StaffMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = AttributeAdminSerializer
    required_permissions = CATALOG_PERMS
    queryset = Attribute.objects.all()

    def perform_update(self, serializer):
        attribute = serializer.save()
        audit.record(self.request, "attribute.updated", attribute, summary=attribute.name)

    def perform_destroy(self, instance):
        if ProductVariant.objects.filter(values__attribute=instance).exists():
            raise ServiceError(
                "attribute_in_use", "Bu atribut variantlarda ishlatilmoqda, uni o'chirib bo'lmaydi.", status_code=409
            )
        audit.record(self.request, "attribute.deleted", instance, summary=instance.name)
        instance.delete()


class AttributeValueCreate(StaffMixin, APIView):
    required_permissions = CATALOG_MANAGE

    def post(self, request, pk):
        attribute = get_object_or_404(Attribute, pk=pk)
        serializer = AttributeValueAdminSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if attribute.values.filter(value__iexact=serializer.validated_data["value"]).exists():
            raise ServiceError("value_exists", "Bunday qiymat allaqachon mavjud.", status_code=409)
        if "sort_order" not in request.data:
            last = attribute.values.aggregate(m=Max("sort_order"))["m"]
            serializer.validated_data["sort_order"] = (last or 0) + 1
        value = serializer.save(attribute=attribute)
        audit.record(request, "attribute_value.created", value, summary=f"{attribute.name}: {value.value}")
        return Response(AttributeValueAdminSerializer(value).data, status=status.HTTP_201_CREATED)


class AttributeValueDetail(StaffMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = AttributeValueAdminSerializer
    required_permissions = CATALOG_PERMS
    queryset = AttributeValue.objects.select_related("attribute")

    def perform_update(self, serializer):
        value = serializer.save()
        audit.record(self.request, "attribute_value.updated", value, summary=str(value))

    def perform_destroy(self, instance):
        if instance.variants.exists():
            raise ServiceError(
                "value_in_use", "Bu qiymat variantlarda ishlatilmoqda, uni o'chirib bo'lmaydi.", status_code=409
            )
        audit.record(self.request, "attribute_value.deleted", instance, summary=str(instance))
        instance.delete()


# ---------------------------------------------------------------- products
def _admin_products():
    variants = ProductVariant.objects.filter(product=OuterRef("pk"))
    stock = variants.values("product").annotate(t=Sum("inventory__quantity")).values("t")[:1]
    return (
        Product.objects.select_related("category")
        .prefetch_related(Prefetch("images", queryset=ProductImage.objects.order_by("sort_order", "id")))
        .annotate(
            price_min=Subquery(variants.filter(is_active=True).order_by("price").values("price")[:1]),
            price_max=Subquery(variants.filter(is_active=True).order_by("-price").values("price")[:1]),
            stock_total=Coalesce(Subquery(stock, output_field=IntegerField()), Value(0)),
            variants_count=Coalesce(
                Subquery(variants.values("product").annotate(n=Count("pk")).values("n")[:1]), Value(0)
            ),
            sold=Coalesce(sold_subquery(), Value(0)),
        )
    )


def _product_detail_queryset():
    return Product.objects.select_related("category").prefetch_related(
        Prefetch("images", queryset=ProductImage.objects.order_by("sort_order", "id")),
        Prefetch(
            "variants",
            queryset=ProductVariant.objects.select_related("inventory").prefetch_related("values__attribute"),
        ),
    )


class ProductListCreate(StaffMixin, generics.ListCreateAPIView):
    required_permissions = CATALOG_PERMS

    def get_serializer_class(self):
        return ProductListAdminSerializer if self.request.method == "GET" else ProductAdminSerializer

    def get_queryset(self):
        qs = _admin_products()
        params = self.request.query_params
        if search := params.get("search", "").strip():
            qs = qs.filter(
                Q(name__icontains=search) | Q(slug__icontains=search) | Q(variants__sku__icontains=search)
            ).distinct()
        if category := params.get("category"):
            qs = qs.filter(category_id=category) if category.isdigit() else qs.none()
        if params.get("status") == "active":
            qs = qs.filter(is_active=True)
        elif params.get("status") == "inactive":
            qs = qs.filter(is_active=False)
        threshold = StoreSettings.load().low_stock_threshold
        if params.get("stock") == "out":
            qs = qs.filter(stock_total__lte=0)
        elif params.get("stock") == "low":
            qs = qs.filter(stock_total__gt=0, stock_total__lte=threshold)
        if params.get("demo") == "1":
            qs = qs.filter(is_demo=True)
        ordering = {
            "name": ("name",), "-updated": ("-updated_at",), "price": ("price_min",), "-price": ("-price_min",),
            "stock": ("stock_total",), "-sold": ("-sold",),
        }.get(params.get("ordering", ""), ("-updated_at",))
        return qs.order_by(*ordering, "id")

    def create(self, request, *args, **kwargs):
        serializer = ProductAdminSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        product = serializer.save()
        audit.record(request, "product.created", product, summary=product.name)
        product = _product_detail_queryset().get(pk=product.pk)
        return Response(ProductAdminSerializer(product).data, status=status.HTTP_201_CREATED)


class ProductDetail(StaffMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ProductAdminSerializer
    required_permissions = CATALOG_PERMS

    def get_queryset(self):
        return _product_detail_queryset()

    def update(self, request, *args, **kwargs):
        product = self.get_object()
        serializer = ProductAdminSerializer(product, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        changes = audit.diff(
            product, serializer.validated_data,
            ["name", "slug", "category", "is_active", "is_featured", "is_new", "is_hit"],
        )
        serializer.save()
        audit.record(request, "product.updated", product, summary=product.name, changes=changes)
        return Response(ProductAdminSerializer(_product_detail_queryset().get(pk=product.pk)).data)

    def perform_destroy(self, instance):
        audit.record(self.request, "product.deleted", instance, summary=instance.name)
        for image in instance.images.all():
            image.delete()
        instance.delete()


# ---------------------------------------------------------------- variants
def _variant_queryset():
    return ProductVariant.objects.select_related("product", "inventory").prefetch_related("values__attribute")


class VariantCreate(StaffMixin, APIView):
    required_permissions = CATALOG_MANAGE

    def post(self, request, pk):
        product = get_object_or_404(Product, pk=pk)
        serializer = VariantAdminSerializer(data=request.data, context={"product": product, "actor": request.user})
        serializer.is_valid(raise_exception=True)
        variant = serializer.save()
        audit.record(
            request, "variant.created", variant, summary=f"{product.name} · {variant.sku}",
            changes={"price": [None, variant.price]},
        )
        return Response(VariantAdminSerializer(_variant_queryset().get(pk=variant.pk)).data,
                        status=status.HTTP_201_CREATED)


class VariantDetail(StaffMixin, APIView):
    required_permissions = CATALOG_PERMS

    def _get(self, pk):
        return get_object_or_404(_variant_queryset(), pk=pk)

    def get(self, request, pk):
        return Response(VariantAdminSerializer(self._get(pk)).data)

    def patch(self, request, pk):
        variant = self._get(pk)
        serializer = VariantAdminSerializer(
            variant, data=request.data, partial=True, context={"product": variant.product, "actor": request.user}
        )
        serializer.is_valid(raise_exception=True)
        changes = audit.diff(variant, serializer.validated_data, ["price", "compare_at_price", "is_active", "sku"])
        if "stock" in serializer.validated_data:
            current = getattr(getattr(variant, "inventory", None), "quantity", 0)
            if current != serializer.validated_data["stock"]:
                changes["stock"] = [current, serializer.validated_data["stock"]]
        variant = serializer.save()
        action = "variant.price_changed" if "price" in changes or "compare_at_price" in changes else "variant.updated"
        audit.record(request, action, variant, summary=f"{variant.product.name} · {variant.sku}", changes=changes)
        return Response(VariantAdminSerializer(self._get(pk)).data)

    def delete(self, request, pk):
        variant = self._get(pk)
        audit.record(request, "variant.deleted", variant, summary=f"{variant.product.name} · {variant.sku}")
        was_default = variant.is_default
        product = variant.product
        variant.delete()
        if was_default:
            replacement = product.variants.order_by("price").first()
            if replacement:
                replacement.is_default = True
                replacement.save(update_fields=["is_default"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class StockSerializer(serializers.Serializer):
    quantity = serializers.IntegerField(min_value=0, max_value=1_000_000)
    note = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class VariantStock(StaffMixin, APIView):
    required_permissions = INVENTORY_MANAGE

    def post(self, request, pk):
        variant = get_object_or_404(ProductVariant.objects.select_related("product"), pk=pk)
        serializer = StockSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        before = Inventory.objects.filter(variant=variant).values_list("quantity", flat=True).first() or 0
        inventory = set_stock(variant, serializer.validated_data["quantity"], actor=request.user,
                              note=serializer.validated_data["note"])
        audit.record(
            request, "inventory.adjusted", variant, summary=f"{variant.product.name} · {variant.sku}",
            changes={"quantity": [before, inventory.quantity]},
        )
        return Response({"variant_id": variant.pk, "quantity": inventory.quantity})


class VariantMovements(StaffMixin, generics.ListAPIView):
    required_permissions = CATALOG_VIEW

    class MovementSerializer(serializers.ModelSerializer):
        actor_name = serializers.CharField(source="actor.username", default="", read_only=True)
        order_number = serializers.CharField(source="order.number", default="", read_only=True)

        class Meta:
            model = StockMovement
            fields = ["id", "delta", "quantity_after", "reason", "note", "actor_name", "order_number", "created_at"]

    serializer_class = MovementSerializer

    def get_queryset(self):
        return StockMovement.objects.filter(variant_id=self.kwargs["pk"]).select_related("actor", "order")


# ---------------------------------------------------------------- images
class ProductImages(StaffMixin, APIView):
    required_permissions = CATALOG_MANAGE
    throttle_classes = [PrincipalScopedRateThrottle]
    throttle_scope = "upload"

    def post(self, request, pk):
        product = get_object_or_404(Product, pk=pk)
        files = request.FILES.getlist("images")
        if not files:
            raise ServiceError("image_required", "Kamida bitta rasm tanlang.")
        existing = product.images.count()
        if existing + len(files) > MAX_IMAGES_PER_PRODUCT:
            raise ServiceError("too_many_images", f"Bitta mahsulotga ko'pi bilan {MAX_IMAGES_PER_PRODUCT} ta rasm.")
        processed = [process_image(f) for f in files]  # validate everything before saving anything
        last = product.images.aggregate(m=Max("sort_order"))["m"] or 0
        created = []
        for offset, (main, thumb, (width, height)) in enumerate(processed, start=1):
            image = ProductImage(product=product, alt=product.name, width=width, height=height,
                                 sort_order=last + offset)
            image.image.save(main.name, main, save=False)
            image.thumbnail.save(thumb.name, thumb, save=False)
            image.save()
            created.append(image)
        audit.record(request, "product.images_added", product, summary=f"{product.name}: +{len(created)}")
        return Response(ImageAdminSerializer(created, many=True).data, status=status.HTTP_201_CREATED)


class ProductImagesReorder(StaffMixin, APIView):
    required_permissions = CATALOG_MANAGE

    def post(self, request, pk):
        serializer = ReorderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        _reorder(ProductImage, serializer.validated_data["ids"], product_id=pk)
        return Response({"ok": True})


class ProductImageDetail(StaffMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ImageAdminSerializer
    required_permissions = CATALOG_PERMS
    queryset = ProductImage.objects.all()

    def perform_destroy(self, instance):
        audit.record(self.request, "product.image_deleted", instance.product, summary=instance.product.name)
        instance.delete()

