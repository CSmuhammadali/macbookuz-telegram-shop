from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.api import CustomerMixin
from apps.orders.models import OPEN_STATUSES
from apps.orders.validators import normalize_phone

from .models import Customer


class ProfileSerializer(serializers.ModelSerializer):
    orders_count = serializers.SerializerMethodField()
    active_orders_count = serializers.SerializerMethodField()

    class Meta:
        model = Customer
        fields = [
            "telegram_id", "first_name", "last_name", "username", "photo_url", "language_code",
            "full_name", "phone", "default_address", "orders_count", "active_orders_count", "created_at",
        ]
        read_only_fields = ["telegram_id", "first_name", "last_name", "username", "photo_url", "language_code",
                            "created_at"]

    def get_orders_count(self, obj):
        return obj.orders.count()

    def get_active_orders_count(self, obj):
        return obj.orders.filter(status__in=OPEN_STATUSES).count()


class ProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ["full_name", "phone", "default_address"]
        extra_kwargs = {"full_name": {"max_length": 160}, "default_address": {"max_length": 300}}

    def validate_phone(self, value):
        return normalize_phone(value) if value else ""


class MeView(CustomerMixin, APIView):
    def get(self, request):
        return Response(ProfileSerializer(request.user).data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(ProfileSerializer(request.user).data)
