from datetime import datetime, time

from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.api import StaffMixin
from apps.staff import audit
from apps.staff.permissions import ORDERS_MANAGE, ORDERS_VIEW

from . import services
from .models import ALLOWED_TRANSITIONS, Order, OrderNote, OrderStatus, OrderStatusEvent
from .serializers import OrderItemSerializer


class AdminEventSerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()

    class Meta:
        model = OrderStatusEvent
        fields = ["id", "from_status", "to_status", "actor_name", "by_customer", "note", "created_at"]

    def get_actor_name(self, obj):
        if obj.by_customer:
            return "Mijoz"
        return obj.actor.display_name if obj.actor else "Tizim"


class NoteSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = OrderNote
        fields = ["id", "text", "author_name", "created_at"]

    def get_author_name(self, obj):
        return obj.author.display_name if obj.author else "—"


class AdminOrderListSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    customer_username = serializers.CharField(source="customer.username", read_only=True)
    customer_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = Order
        fields = [
            "number", "status", "status_label", "customer_id", "customer_name", "customer_username", "phone",
            "delivery_method", "total", "items_count", "created_at", "updated_at",
        ]


class AdminOrderDetailSerializer(AdminOrderListSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    events = AdminEventSerializer(many=True, read_only=True)
    notes = NoteSerializer(many=True, read_only=True)
    allowed_transitions = serializers.SerializerMethodField()
    customer = serializers.SerializerMethodField()

    class Meta(AdminOrderListSerializer.Meta):
        fields = AdminOrderListSerializer.Meta.fields + [
            "address", "customer_note", "subtotal", "delivery_fee", "cancel_reason", "language", "items",
            "events", "notes", "allowed_transitions", "customer",
        ]

    def get_allowed_transitions(self, obj):
        order = [s.value for s in OrderStatus]
        return sorted(ALLOWED_TRANSITIONS[obj.status], key=order.index)

    def get_customer(self, obj):
        c = obj.customer
        return {
            "id": c.pk,
            "telegram_id": c.telegram_id,
            "username": c.username,
            "display_name": c.display_name,
            "photo_url": c.photo_url,
            "orders_count": c.orders.count(),
        }


def _parse_date(value: str, end: bool):
    try:
        day = datetime.strptime(value, "%Y-%m-%d").date()
    except (TypeError, ValueError):
        return None
    return timezone.make_aware(datetime.combine(day, time.max if end else time.min))


class AdminOrderList(StaffMixin, generics.ListAPIView):
    serializer_class = AdminOrderListSerializer
    required_permissions = ORDERS_VIEW

    def get_queryset(self):
        qs = Order.objects.select_related("customer")
        params = self.request.query_params
        statuses = [s for s in params.get("status", "").split(",") if s in OrderStatus.values]
        if statuses:
            qs = qs.filter(status__in=statuses)
        if search := params.get("search", "").strip()[:60]:
            digits = "".join(ch for ch in search if ch.isdigit())
            condition = (
                Q(number__icontains=search)
                | Q(customer_name__icontains=search)
                | Q(customer__username__icontains=search.lstrip("@"))
            )
            if len(digits) >= 4:
                condition |= Q(phone__contains=digits)
            qs = qs.filter(condition)
        if method := params.get("delivery_method"):
            qs = qs.filter(delivery_method=method)
        if start := _parse_date(params.get("date_from"), end=False):
            qs = qs.filter(created_at__gte=start)
        if finish := _parse_date(params.get("date_to"), end=True):
            qs = qs.filter(created_at__lte=finish)
        if customer := params.get("customer"):
            qs = qs.filter(customer_id=customer) if customer.isdigit() else qs.none()
        return qs.order_by("-created_at")


class AdminOrderCounts(StaffMixin, APIView):
    required_permissions = ORDERS_VIEW

    def get(self, request):
        counts = dict(Order.objects.values_list("status").annotate(n=Count("pk")))
        return Response({status_: counts.get(status_, 0) for status_ in OrderStatus.values} | {
            "ALL": sum(counts.values())
        })


def _detail_queryset():
    return Order.objects.select_related("customer").prefetch_related(
        "items", "events__actor", "notes__author"
    )


class AdminOrderDetail(StaffMixin, APIView):
    required_permissions = ORDERS_VIEW

    def get(self, request, number):
        order = get_object_or_404(_detail_queryset(), number=number)
        return Response(AdminOrderDetailSerializer(order).data)


class StatusChangeSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=OrderStatus.choices)
    note = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    cancel_reason = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")


class AdminOrderStatus(StaffMixin, APIView):
    required_permissions = ORDERS_MANAGE

    def post(self, request, number):
        order = get_object_or_404(Order, number=number)
        serializer = StatusChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        previous = order.status
        data = serializer.validated_data
        order = services.change_status(
            order, data["status"], actor=request.user, note=data["note"], cancel_reason=data["cancel_reason"]
        )
        audit.record(
            request, "order.status_changed", order, summary=order.number, changes={"status": [previous, order.status]}
        )
        return Response(AdminOrderDetailSerializer(_detail_queryset().get(pk=order.pk)).data)


class AdminOrderNotes(StaffMixin, APIView):
    required_permissions = ORDERS_MANAGE

    def post(self, request, number):
        order = get_object_or_404(Order, number=number)
        text = str(request.data.get("text", "")).strip()
        if not text:
            raise serializers.ValidationError({"text": ["Izoh matnini kiriting."]})
        note = OrderNote.objects.create(order=order, author=request.user, text=text[:2000])
        audit.record(request, "order.note_added", order, summary=order.number)
        return Response(NoteSerializer(note).data, status=status.HTTP_201_CREATED)
