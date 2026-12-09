import uuid

import pytest

from apps.accounts.models import Role
from apps.cart.services import add_item
from apps.customers.models import Customer
from apps.orders.models import OrderStatus
from apps.orders.services import change_status, create_order

pytestmark = pytest.mark.django_db


def _order(customer, variant, qty):
    add_item(customer, variant.pk, qty)
    order, _ = create_order(customer, customer_name="A", phone="+998901234567", delivery_method="PICKUP",
                            idempotency_key=uuid.uuid4())
    return order


def test_overview_numbers_come_from_orders(staff_client, catalog):
    customer = Customer.objects.create(telegram_id=1)
    completed = _order(customer, catalog["v1"], 2)  # 40m
    for status in (OrderStatus.CONFIRMED, OrderStatus.READY, OrderStatus.COMPLETED):
        change_status(completed, status)
    cancelled = _order(customer, catalog["v2"], 1)  # 30m, cancelled -> restocked
    change_status(cancelled, OrderStatus.CANCELLED)
    _order(customer, catalog["v1"], 1)  # 20m open

    client, _ = staff_client(Role.MANAGER)
    data = client.get("/api/v1/admin/analytics/overview/?days=7").data
    totals = data["totals"]
    assert totals["orders_total"] == 3
    assert totals["orders_today"] == 3
    assert totals["completed_count"] == 1
    assert totals["pending_count"] == 1
    assert totals["cancelled_count"] == 1
    assert totals["revenue_total"] == 40_000_000
    assert totals["revenue_period"] == 40_000_000
    assert totals["pipeline_value"] == 20_000_000
    assert totals["average_order_value"] == 40_000_000
    assert data["best_sellers"][0]["units"] == 3
    assert data["best_sellers"][0]["revenue"] == 60_000_000
    assert len(data["series"]) == 7
    assert data["series"][-1]["orders"] == 2
    assert data["series"][-1]["revenue"] == 40_000_000
    assert data["inventory"]["units_in_stock"] == 2 + 1  # v1: 5-2-1, v2 restocked to 1
    assert [row["sku"] for row in data["low_stock"]] == ["MBP14-36", "MBP14-18"]


def test_overview_is_empty_without_data(staff_client):
    client, _ = staff_client(Role.SUPERADMIN)
    data = client.get("/api/v1/admin/analytics/overview/").data
    assert data["totals"]["orders_total"] == 0
    assert data["totals"]["revenue_total"] == 0
    assert data["best_sellers"] == []
    assert len(data["series"]) == 30
