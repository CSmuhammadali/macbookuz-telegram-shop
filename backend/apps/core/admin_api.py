from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.staff import audit
from apps.staff.permissions import SETTINGS_MANAGE, SETTINGS_VIEW

from .api import StaffMixin
from .models import StoreSettings


class StoreSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = StoreSettings
        exclude = ["id"]
        read_only_fields = ["updated_at"]

    def validate_support_username(self, value):
        value = value.strip().lstrip("@")
        if value and not all(ch.isalnum() or ch == "_" for ch in value):
            raise serializers.ValidationError("Username faqat harf, raqam va _ dan iborat bo'ladi.")
        return value

    def validate_orders_chat_id(self, value):
        value = value.strip()
        if value and not value.lstrip("-").isdigit():
            raise serializers.ValidationError("Chat ID raqam bo'lishi kerak (masalan, -1001234567890).")
        return value

    def validate(self, attrs):
        delivery = attrs.get("delivery_enabled", getattr(self.instance, "delivery_enabled", True))
        pickup = attrs.get("pickup_enabled", getattr(self.instance, "pickup_enabled", True))
        if not delivery and not pickup:
            raise serializers.ValidationError("Kamida bitta qabul qilish usuli yoqilgan bo'lishi kerak.")
        return attrs


class StoreSettingsView(StaffMixin, APIView):
    required_permissions = {"SAFE": SETTINGS_VIEW, "*": SETTINGS_MANAGE}

    def get(self, request):
        return Response(StoreSettingsSerializer(StoreSettings.load()).data)

    def put(self, request):
        instance = StoreSettings.objects.get_or_create(pk=1)[0]
        serializer = StoreSettingsSerializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        changes = audit.diff(instance, serializer.validated_data, list(serializer.validated_data.keys()))
        serializer.save()
        audit.record(request, "settings.updated", instance, summary="Do'kon sozlamalari", changes=changes)
        return Response(StoreSettingsSerializer(StoreSettings.load()).data)
