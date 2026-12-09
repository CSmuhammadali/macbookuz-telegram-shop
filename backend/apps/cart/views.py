from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.api import CustomerMixin

from . import services
from .serializers import AddItemSerializer, UpdateItemSerializer, serialize_cart


def cart_response(request, http_status=status.HTTP_200_OK):
    cart = services.get_cart(request.user)
    return Response(serialize_cart(services.cart_items_queryset(cart), request), status=http_status)


class CartView(CustomerMixin, APIView):
    def get(self, request):
        return cart_response(request)

    def delete(self, request):
        services.clear(request.user)
        return cart_response(request)


class CartItemsView(CustomerMixin, APIView):
    def post(self, request):
        serializer = AddItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.add_item(request.user, **serializer.validated_data)
        return cart_response(request, status.HTTP_201_CREATED)


class CartItemDetailView(CustomerMixin, APIView):
    def patch(self, request, item_id):
        serializer = UpdateItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.update_item(request.user, item_id, serializer.validated_data["quantity"])
        return cart_response(request)

    def delete(self, request, item_id):
        services.remove_item(request.user, item_id)
        return cart_response(request)
