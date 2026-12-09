"""Dashboard analytics. Every number is computed from the database; nothing is estimated."""

from datetime import timedelta

from django.db.models import Count, F, Q, Sum
from django.db.models.functions import Coalesce, TruncDate
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalog.models import Product, ProductVariant
from apps.core.api import StaffMixin
from apps.core.models import StoreSettings
from apps.inventory.models import Inventory
from apps.orders.models import OPEN_STATUSES, Order, OrderItem, OrderStatus, OrderStatusEvent
from apps.staff.permissions import ANALYTICS_VIEW, DASHBOARD_VIEW, has_perm

ALLOWED_RANGES = (7, 30, 90)


class OverviewView(StaffMixin, APIView):
    required_permissions = DASHBOARD_VIEW

    def get(self, request):
        try:
            days = int(request.query_params.get("days", 30))
        except ValueError:
            days = 30
        days = days if days in ALLOWED_RANGES else 30
        show_money = has_perm(request.user, ANALYTICS_VIEW)

        now = timezone.localtime()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        period_start = today_start - timedelta(days=days - 1)
        orders = Order.objects.all()
        live_orders = orders.exclude(status=OrderStatus.CANCELLED)
        completed = orders.filter(status=OrderStatus.COMPLETED)

        status_counts = dict(orders.values_list("status").annotate(n=Count("pk")))
        totals = {
            "orders_total": sum(status_counts.values()),
            "orders_today": orders.filter(created_at__gte=today_start).count(),
            "orders_period": orders.filter(created_at__gte=period_start).count(),
            "completed_count": status_counts.get(OrderStatus.COMPLETED, 0),
            "pending_count": sum(status_counts.get(s, 0) for s in OPEN_STATUSES),
            "new_count": status_counts.get(OrderStatus.NEW, 0),
            "cancelled_count": status_counts.get(OrderStatus.CANCELLED, 0),
        }
        if show_money:
            completed_agg = completed.aggregate(total=Coalesce(Sum("total"), 0), n=Count("pk"))
            period_completed = OrderStatusEvent.objects.filter(
                to_status=OrderStatus.COMPLETED, created_at__gte=period_start
            ).values_list("order_id", flat=True)
            totals |= {
                "revenue_total": completed_agg["total"],
                "revenue_period": completed.filter(pk__in=period_completed).aggregate(t=Coalesce(Sum("total"), 0))["t"],
                "pipeline_value": orders.filter(status__in=OPEN_STATUSES).aggregate(t=Coalesce(Sum("total"), 0))["t"],
                "average_order_value": (completed_agg["total"] // completed_agg["n"]) if completed_agg["n"] else 0,
            }

        # Inventory
        threshold = StoreSettings.load().low_stock_threshold
        active_variants = ProductVariant.objects.filter(is_active=True, product__is_active=True)
        stock_rows = Inventory.objects.filter(variant__in=active_variants)
        inventory = {
            "products_active": Product.objects.filter(is_active=True).count(),
            "products_in_stock": Product.objects.filter(
                is_active=True, variants__is_active=True, variants__inventory__quantity__gt=0
            ).distinct().count(),
            "variants_in_stock": stock_rows.filter(quantity__gt=0).count(),
            "units_in_stock": stock_rows.aggregate(u=Coalesce(Sum("quantity"), 0))["u"],
            "out_of_stock_variants": active_variants.filter(
                Q(inventory__isnull=True) | Q(inventory__quantity__lte=0)
            ).count(),
        }
        low_rows = (
            stock_rows.filter(quantity__gt=0)
            .filter(
                Q(low_stock_threshold__isnull=True, quantity__lte=threshold)
                | Q(low_stock_threshold__isnull=False, quantity__lte=F("low_stock_threshold"))
            )
            .select_related("variant__product")
            .prefetch_related("variant__values__attribute")
            .order_by("quantity")
        )
        inventory["low_stock_count"] = low_rows.count()
        low_stock = [
            {
                "variant_id": row.variant_id,
                "product_id": row.variant.product_id,
                "product_name": row.variant.product.name,
                "label": row.variant.label(),
                "sku": row.variant.sku,
                "quantity": row.quantity,
            }
            for row in low_rows[:8]
        ]

        # Best sellers (by units, cancelled orders excluded) within the period.
        sold = (
            OrderItem.objects.filter(order__created_at__gte=period_start)
            .exclude(order__status=OrderStatus.CANCELLED)
            .values("product_id", "product_name")
            .annotate(units=Sum("quantity"), revenue=Sum("line_total"), orders=Count("order", distinct=True))
            .order_by("-units", "-revenue")[:6]
        )
        best_sellers = [
            {
                "product_id": row["product_id"],
                "product_name": row["product_name"],
                "units": row["units"],
                "orders": row["orders"],
                "revenue": row["revenue"] if show_money else None,
            }
            for row in sold
        ]

        # Daily series for the chart.
        per_day = {
            row["day"]: row
            for row in live_orders.filter(created_at__gte=period_start)
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(orders=Count("pk"), value=Coalesce(Sum("total"), 0))
        }
        revenue_per_day = {
            row["day"]: row["value"]
            for row in OrderStatusEvent.objects.filter(to_status=OrderStatus.COMPLETED, created_at__gte=period_start)
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(value=Coalesce(Sum("order__total"), 0))
        }
        series = []
        for offset in range(days):
            day = (period_start + timedelta(days=offset)).date()
            row = per_day.get(day, {})
            point = {"date": day.isoformat(), "orders": row.get("orders", 0)}
            if show_money:
                point["order_value"] = row.get("value", 0)
                point["revenue"] = revenue_per_day.get(day, 0)
            series.append(point)

        recent = (
            orders.select_related("customer")
            .order_by("-created_at")
            .values("number", "status", "customer_name", "total", "created_at", "items_count")[:6]
        )
        return Response(
            {
                "days": days,
                "show_money": show_money,
                "totals": totals,
                "status_breakdown": {s: status_counts.get(s, 0) for s in OrderStatus.values},
                "inventory": inventory,
                "low_stock": low_stock,
                "best_sellers": best_sellers,
                "series": series,
                # Operators handle these orders anyway, so order totals stay visible to them.
                "recent_orders": list(recent),
                "generated_at": now.isoformat(),
            }
        )
