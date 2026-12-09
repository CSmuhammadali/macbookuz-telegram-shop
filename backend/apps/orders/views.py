from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.api import CustomerMixin
from apps.core.i18n import get_language
from apps.core.throttling import PrincipalScopedRateThrottle

from . import services
from .models import Order
from .serializers import CancelSerializer, OrderCreateSerializer, OrderDetailSerializer, OrderListSerializer


def _customer_orders(customer):
    return Order.objects.filter(customer=customer).prefetch_related("items", "events")


class OrderListCreateView(CustomerMixin, generics.ListAPIView):
    serializer_class = OrderListSerializer
    throttle_scope = "order_create"

    def get_throttles(self):
        throttles = super().get_throttles()
        if self.request.method == "POST":
            throttles.append(PrincipalScopedRateThrottle())
        return throttles

    def get_queryset(self):
        return _customer_orders(self.request.user)

    def post(self, request):
        serializer = OrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        order, created = services.create_order(
            request.user,
            customer_name=data["customer_name"],
            phone=data["phone"],
            delivery_method=data["delivery_method"],
            address=data["address"],
            note=data["note"],
            idempotency_key=data["idempotency_key"],
            language=get_language(request),
        )
        order = _customer_orders(request.user).get(pk=order.pk)
        return Response(
            OrderDetailSerializer(order).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK
        )


class OrderDetailView(CustomerMixin, APIView):
    def get(self, request, number):
        order = get_object_or_404(_customer_orders(request.user), number=number)
        return Response(OrderDetailSerializer(order).data)


class OrderCancelView(CustomerMixin, APIView):
    def post(self, request, number):
        order = get_object_or_404(Order, customer=request.user, number=number)
        serializer = CancelSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.cancel_by_customer(order, serializer.validated_data["reason"])
        order = _customer_orders(request.user).get(pk=order.pk)
        return Response(OrderDetailSerializer(order).data)
