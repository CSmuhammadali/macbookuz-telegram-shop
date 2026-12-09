from django.db.models import Max, Min
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.api import PublicMixin
from apps.core.i18n import get_language, localized
from apps.promotions.serializers import BannerSerializer
from apps.promotions.models import Banner

from . import queries
from .filters import ORDERINGS, ProductFilter
from .models import Attribute, ProductVariant
from .serializers import CategorySerializer, ProductCardSerializer, ProductDetailSerializer

HOME_SECTION_SIZE = 8


class CategoryListView(PublicMixin, generics.ListAPIView):
    serializer_class = CategorySerializer
    pagination_class = None

    def get_queryset(self):
        return queries.public_categories()


class ProductListView(PublicMixin, generics.ListAPIView):
    serializer_class = ProductCardSerializer
    filterset_class = ProductFilter

    def get_queryset(self):
        queryset = queries.public_products()
        if "ordering" not in self.request.query_params:
            queryset = queryset.order_by(*ORDERINGS["popular"])
        return queryset


class ProductDetailView(PublicMixin, APIView):
    def get(self, request, slug):
        product = get_object_or_404(queries.public_products(), slug=slug)
        context = {"request": request}
        data = ProductDetailSerializer(product, context=context).data
        related = (
            queries.public_products()
            .filter(category_id=product.category_id)
            .exclude(pk=product.pk)
            .order_by(*ORDERINGS["popular"])[:8]
        )
        data["related"] = ProductCardSerializer(related, many=True, context=context).data
        return Response(data)


class FacetsView(PublicMixin, APIView):
    """Options for the catalog filter sheet, scoped to an optional category."""

    def get(self, request):
        lang = get_language(request)
        products = queries.public_products()
        category = request.query_params.get("category")
        if category:
            products = products.filter(category__slug=category)
        product_ids = list(products.values_list("pk", flat=True))
        variants = ProductVariant.objects.filter(product_id__in=product_ids, is_active=True)
        bounds = variants.aggregate(low=Min("price"), high=Max("price"))

        attributes = []
        for attribute in Attribute.objects.filter(is_filterable=True).prefetch_related("values"):
            used = set(variants.filter(values__attribute=attribute).values_list("values__pk", flat=True))
            values = [
                {"id": v.pk, "value": localized(v, "value", lang), "color_hex": v.color_hex}
                for v in attribute.values.all()
                if v.pk in used
            ]
            if values:
                attributes.append(
                    {"id": attribute.pk, "code": attribute.code, "name": localized(attribute, "name", lang),
                     "kind": attribute.kind, "values": values}
                )
        conditions = sorted(set(variants.values_list("condition", flat=True)))
        return Response(
            {"price_min": bounds["low"], "price_max": bounds["high"], "attributes": attributes, "conditions": conditions}
        )


class HomeView(PublicMixin, APIView):
    """Everything the home screen needs in one round trip."""

    def get(self, request):
        context = {"request": request}
        products = queries.public_products()

        def section(queryset):
            return ProductCardSerializer(queryset[:HOME_SECTION_SIZE], many=True, context=context).data

        featured = section(products.filter(is_featured=True).order_by("sort_order", "-created_at"))
        popular = section(products.filter(is_hit=True).order_by("-sold", "sort_order", "-created_at"))
        if not popular:
            popular = section(products.filter(sold__gt=0).order_by("-sold"))
        new_arrivals = section(products.filter(is_new=True).order_by("-created_at"))
        if not new_arrivals:
            new_arrivals = section(products.order_by("-created_at"))
        offers = section(products.filter(has_discount=True).order_by("sort_order", "-created_at"))

        banners = Banner.objects.live().select_related("product", "category")
        return Response(
            {
                "banners": BannerSerializer(banners, many=True, context=context).data,
                "categories": CategorySerializer(queries.public_categories(), many=True, context=context).data,
                "featured": featured,
                "popular": popular,
                "new_arrivals": new_arrivals,
                "offers": offers,
            }
        )
