import uuid

import pytest

from apps.inventory.models import Inventory, StockMovement
from apps.notifications.models import Notification
from apps.orders.models import Order, OrderStatus

pytestmark = pytest.mark.django_db(transaction=False)


def checkout_payload(**overrides):
    payload = {
        "customer_name": "Ali Valiyev",
        "phone": "+998 90 123 45 67",
        "delivery_method": "DELIVERY",
        "address": "Toshkent, Chilonzor 7-mavze, 12-uy",
        "note": "Kechqurun qo'ng'iroq qiling",
        "idempotency_key": str(uuid.uuid4()),
    }
    payload.update(overrides)
    return payload


def fill_cart(client, variant, quantity=1):
    response = client.post("/api/v1/cart/items/", {"variant_id": variant.pk, "quantity": quantity}, format="json")
    assert response.status_code == 201, response.data


@pytest.fixture
def on_commit_immediately(django_capture_on_commit_callbacks):
    return django_capture_on_commit_callbacks


def test_order_creation_reserves_stock_clears_cart_and_snapshots(customer_client, catalog, on_commit_immediately):
    client, customer = customer_client()
    fill_cart(client, catalog["v1"], 2)
    fill_cart(client, catalog["v2"], 1)
    with on_commit_immediately(execute=True):
        response = client.post("/api/v1/orders/", checkout_payload(), format="json")
    assert response.status_code == 201, response.data
    order = response.data
    assert order["status"] == "NEW"
    assert order["number"].startswith("MZ-")
    assert order["subtotal"] == 70_000_000
    assert order["total"] == 70_000_000  # delivery fee not configured -> agreed separately
    assert order["delivery_fee"] is None
    assert order["phone"] == "+998901234567"
    assert {i["sku"] for i in order["items"]} == {"MBP14-18", "MBP14-36"}

    assert Inventory.objects.get(variant=catalog["v1"]).quantity == 3
    assert Inventory.objects.get(variant=catalog["v2"]).quantity == 0
    assert StockMovement.objects.filter(reason="ORDER").count() == 2
    assert client.get("/api/v1/cart/").data["items"] == []
    customer.refresh_from_db()
    assert customer.phone == "+998901234567"
    kinds = set(Notification.objects.values_list("kind", flat=True))
    assert "ORDER_CREATED" in kinds

    # A later price change never rewrites history.
    catalog["v1"].price = 1
    catalog["v1"].save()
    catalog["product"].name = "Renamed"
    catalog["product"].save()
    detail = client.get(f"/api/v1/orders/{order['number']}/").data
    item = next(i for i in detail["items"] if i["sku"] == "MBP14-18")
    assert item["unit_price"] == 20_000_000
    assert item["product_name"] == 'MacBook Pro 14"'
    assert item["variant_label"] == "18 GB · Space Black"
    assert detail["total"] == 70_000_000


def test_duplicate_submission_returns_same_order(customer_client, catalog):
    client, _ = customer_client()
    fill_cart(client, catalog["v1"], 1)
    payload = checkout_payload()
    first = client.post("/api/v1/orders/", payload, format="json")
    second = client.post("/api/v1/orders/", payload, format="json")
    assert first.status_code == 201
    assert second.status_code == 200
    assert first.data["number"] == second.data["number"]
    assert Order.objects.count() == 1
    assert Inventory.objects.get(variant=catalog["v1"]).quantity == 4


def test_validation_errors(customer_client, catalog):
    client, _ = customer_client()
    assert client.post("/api/v1/orders/", checkout_payload(), format="json").data["error"]["code"] == "cart_empty"
    fill_cart(client, catalog["v1"])
    bad_phone = client.post("/api/v1/orders/", checkout_payload(phone="123"), format="json")
    assert bad_phone.status_code == 400 and "phone" in bad_phone.data["error"]["details"]
    no_address = client.post("/api/v1/orders/", checkout_payload(address=""), format="json")
    assert no_address.status_code == 400 and "address" in no_address.data["error"]["details"]
    pickup = client.post("/api/v1/orders/", checkout_payload(delivery_method="PICKUP", address=""), format="json")
    assert pickup.status_code == 201
    assert pickup.data["delivery_fee"] == 0
    assert pickup.data["address"] == ""


def test_delivery_fee_from_settings(customer_client, catalog):
    from apps.core.models import StoreSettings

    store = StoreSettings.load()
    store.delivery_fee = 50_000
    store.save()
    client, _ = customer_client()
    fill_cart(client, catalog["v1"])
    order = client.post("/api/v1/orders/", checkout_payload(), format="json").data
    assert order["delivery_fee"] == 50_000
    assert order["total"] == 20_050_000


def test_stock_changed_since_added_to_cart(customer_client, catalog):
    client, _ = customer_client()
    fill_cart(client, catalog["v1"], 3)
    Inventory.objects.filter(variant=catalog["v1"]).update(quantity=2)
    response = client.post("/api/v1/orders/", checkout_payload(), format="json")
    assert response.status_code == 409
    assert response.data["error"]["code"] == "stock_changed"
    assert response.data["error"]["details"]["items"][0]["available"] == 2
    assert Order.objects.count() == 0
    assert Inventory.objects.get(variant=catalog["v1"]).quantity == 2


def test_customer_sees_only_own_orders_and_can_cancel_new(customer_client, catalog):
    alice, _ = customer_client(10)
    bob, _ = customer_client(11)
    fill_cart(alice, catalog["v2"])
    number = alice.post("/api/v1/orders/", checkout_payload(), format="json").data["number"]
    assert bob.get(f"/api/v1/orders/{number}/").status_code == 404
    assert bob.get("/api/v1/orders/").data["count"] == 0
    assert alice.get("/api/v1/orders/").data["results"][0]["number"] == number
    assert bob.post(f"/api/v1/orders/{number}/cancel/").status_code == 404

    response = alice.post(f"/api/v1/orders/{number}/cancel/", {"reason": "Fikrim o'zgardi"}, format="json")
    assert response.status_code == 200
    assert response.data["status"] == "CANCELLED"
    assert Inventory.objects.get(variant=catalog["v2"]).quantity == 1


def test_customer_cannot_cancel_after_confirmation(customer_client, catalog):
    from apps.orders.services import change_status

    client, _ = customer_client()
    fill_cart(client, catalog["v1"])
    number = client.post("/api/v1/orders/", checkout_payload(), format="json").data["number"]
    change_status(Order.objects.get(number=number), OrderStatus.CONFIRMED)
    response = client.post(f"/api/v1/orders/{number}/cancel/")
    assert response.status_code == 409
    assert response.data["error"]["code"] == "cannot_cancel"


def test_order_rate_limit(customer_client, catalog, settings):
    settings.REST_FRAMEWORK = {**settings.REST_FRAMEWORK, "DEFAULT_THROTTLE_RATES": {
        **settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"], "order_create": "2/min"}}
    from rest_framework.throttling import SimpleRateThrottle

    SimpleRateThrottle.THROTTLE_RATES = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
    try:
        client, _ = customer_client()
        codes = [client.post("/api/v1/orders/", checkout_payload(), format="json").status_code for _ in range(3)]
        assert codes[-1] == 429
    finally:
        from rest_framework.settings import api_settings

        SimpleRateThrottle.THROTTLE_RATES = api_settings.DEFAULT_THROTTLE_RATES
