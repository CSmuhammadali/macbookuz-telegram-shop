from django.core.files.storage import default_storage
from rest_framework import serializers

from .models import DeliveryMethod, Order, OrderItem, OrderStatus, OrderStatusEvent
from .validators import normalize_phone


class OrderCreateSerializer(serializers.Serializer):
    customer_name = serializers.CharField(min_length=2, max_length=160, trim_whitespace=True)
    phone = serializers.CharField(max_length=32)
    delivery_method = serializers.ChoiceField(choices=DeliveryMethod.choices)
    address = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    note = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    idempotency_key = serializers.UUIDField()

    def validate_phone(self, value):
        return normalize_phone(value)

    def validate_customer_name(self, value):
        if not any(ch.isalpha() for ch in value):
            raise serializers.ValidationError("Ismingizni to'g'ri kiriting.")
        return value

    def validate(self, attrs):
        if attrs["delivery_method"] == DeliveryMethod.DELIVERY and len(attrs.get("address", "").strip()) < 5:
            raise serializers.ValidationError({"address": ["Yetkazib berish manzilini to'liq kiriting."]})
        return attrs


class OrderItemSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = [
            "id", "product_name", "product_slug", "variant_label", "sku", "attributes", "condition",
            "warranty_months", "image", "unit_price", "quantity", "line_total",
        ]

    def get_image(self, obj):
        return default_storage.url(obj.image) if obj.image else None


class OrderEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderStatusEvent
        fields = ["to_status", "created_at"]


class OrderListSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    preview_images = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            "number", "status", "status_label", "total", "items_count", "delivery_method",
            "created_at", "preview_images",
        ]

    def get_preview_images(self, obj):
        return [default_storage.url(item.image) for item in obj.items.all() if item.image][:3]


class OrderDetailSerializer(OrderListSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    events = OrderEventSerializer(many=True, read_only=True)
    can_cancel = serializers.SerializerMethodField()

    class Meta(OrderListSerializer.Meta):
        fields = OrderListSerializer.Meta.fields + [
            "customer_name", "phone", "address", "customer_note", "subtotal", "delivery_fee",
            "cancel_reason", "items", "events", "can_cancel",
        ]

    def get_can_cancel(self, obj):
        return obj.status == OrderStatus.NEW


class CancelSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
