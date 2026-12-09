import django_filters
from django.db.models import Q

from . import queries
from .models import AttributeValue, Product, ProductVariant

ORDERINGS = {
    "popular": ("-is_hit", "-sold", "sort_order", "-created_at"),
    "price_asc": ("min_price", "id"),
    "price_desc": ("-min_price", "id"),
    "newest": ("-created_at", "id"),
}


class ProductFilter(django_filters.FilterSet):
    category = django_filters.CharFilter(field_name="category__slug")
    search = django_filters.CharFilter(method="filter_search")
    min_price = django_filters.NumberFilter(field_name="min_price", lookup_expr="gte")
    max_price = django_filters.NumberFilter(field_name="min_price", lookup_expr="lte")
    in_stock = django_filters.BooleanFilter(method="filter_in_stock")
    condition = django_filters.ChoiceFilter(choices=ProductVariant.Condition.choices, method="filter_condition")
    values = django_filters.CharFilter(method="filter_values")
    discounted = django_filters.BooleanFilter(field_name="has_discount")
    featured = django_filters.BooleanFilter(field_name="is_featured")
    is_new = django_filters.BooleanFilter(field_name="is_new")
    ordering = django_filters.CharFilter(method="filter_ordering")

    class Meta:
        model = Product
        fields = []

    def filter_search(self, queryset, name, value):
        terms = [t for t in value.strip().split() if t][:6]
        for term in terms:
            term = term[:60]
            queryset = queryset.filter(
                Q(name__icontains=term)
                | Q(name_ru__icontains=term)
                | Q(subtitle__icontains=term)
                | Q(category__name__icontains=term)
                | Q(variants__sku__iexact=term)
                | Q(variants__values__value__icontains=term)
            )
        return queryset.distinct() if terms else queryset

    def filter_in_stock(self, queryset, name, value):
        return queryset.filter(queries.in_stock_filter()) if value else queryset

    def filter_condition(self, queryset, name, value):
        return queryset.filter(queries.condition_filter(value))

    def filter_values(self, queryset, name, value):
        ids = [int(v) for v in value.split(",") if v.strip().isdigit()][:20]
        # Several values of the same attribute are OR-ed; different attributes AND-ed.
        by_attribute: dict[int, list[int]] = {}
        for value_id, attribute_id in AttributeValue.objects.filter(pk__in=ids).values_list("pk", "attribute_id"):
            by_attribute.setdefault(attribute_id, []).append(value_id)
        for group in by_attribute.values():
            queryset = queryset.filter(queries.attribute_value_filter(group))
        return queryset

    def filter_ordering(self, queryset, name, value):
        return queryset.order_by(*ORDERINGS.get(value, ORDERINGS["popular"]))
