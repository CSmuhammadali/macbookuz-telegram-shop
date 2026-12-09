from django.db.models import Count, Max, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from rest_framework import generics, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.api import StaffMixin
from apps.orders.models import OrderStatus
from apps.staff import audit
from apps.staff.permissions import CUSTOMERS_MANAGE, CUSTOMERS_VIEW

from .models import Customer


class AdminCustomerSerializer(serializers.ModelSerializer):
    display_name = serializers.CharField(read_only=True)
    orders_count = serializers.IntegerField(read_only=True)
    completed_count = serializers.IntegerField(read_only=True)
    total_spent = serializers.IntegerField(read_only=True)
    last_order_at = serializers.DateTimeField(read_only=True)

    class Meta:
        model = Customer
        fields = [
            "id", "telegram_id", "display_name", "first_name", "last_name", "username", "photo_url",
            "language_code", "is_premium", "full_name", "phone", "default_address", "is_blocked",
            "created_at", "last_seen_at", "orders_count", "completed_count", "total_spent", "last_order_at",
        ]


def _customers():
    completed = Q(orders__status=OrderStatus.COMPLETED)
    return Customer.objects.annotate(
        orders_count=Count("orders", distinct=True),
        completed_count=Count("orders", filter=completed, distinct=True),
        total_spent=Coalesce(Sum("orders__total", filter=completed), Value(0)),
        last_order_at=Max("orders__created_at"),
    )


class AdminCustomerList(StaffMixin, generics.ListAPIView):
    serializer_class = AdminCustomerSerializer
    required_permissions = CUSTOMERS_VIEW

    def get_queryset(self):
        qs = _customers()
        params = self.request.query_params
        if search := params.get("search", "").strip()[:60]:
            condition = (
                Q(full_name__icontains=search) | Q(first_name__icontains=search) | Q(last_name__icontains=search)
                | Q(username__icontains=search.lstrip("@"))
            )
            digits = "".join(ch for ch in search if ch.isdigit())
            if len(digits) >= 4:
                condition |= Q(phone__contains=digits) | Q(telegram_id__startswith=digits)
            qs = qs.filter(condition)
        if params.get("filter") == "buyers":
            qs = qs.filter(orders_count__gt=0)
        elif params.get("filter") == "blocked":
            qs = qs.filter(is_blocked=True)
        ordering = {
            "-spent": ("-total_spent",), "-orders": ("-orders_count",), "-last_seen": ("-last_seen_at",),
        }.get(params.get("ordering", ""), ("-created_at",))
        return qs.order_by(*ordering, "-id")


class BlockSerializer(serializers.Serializer):
    is_blocked = serializers.BooleanField()


class AdminCustomerDetail(StaffMixin, APIView):
    required_permissions = {"SAFE": CUSTOMERS_VIEW, "*": CUSTOMERS_MANAGE}

    def get(self, request, pk):
        customer = get_object_or_404(_customers(), pk=pk)
        return Response(AdminCustomerSerializer(customer).data)

    def patch(self, request, pk):
        customer = get_object_or_404(Customer, pk=pk)
        serializer = BlockSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        previous = customer.is_blocked
        customer.is_blocked = serializer.validated_data["is_blocked"]
        customer.save(update_fields=["is_blocked"])
        audit.record(
            request, "customer.blocked" if customer.is_blocked else "customer.unblocked", customer,
            summary=customer.display_name, changes={"is_blocked": [previous, customer.is_blocked]},
        )
        return Response(AdminCustomerSerializer(get_object_or_404(_customers(), pk=pk)).data)
