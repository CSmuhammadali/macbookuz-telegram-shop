"""Real concurrent checkouts against PostgreSQL: the last unit is sold exactly once."""

import threading
import uuid

import pytest
from django.db import connection, connections

from apps.cart.models import Cart, CartItem
from apps.core.exceptions import ServiceError
from apps.customers.models import Customer
from apps.inventory.models import Inventory
from apps.orders.models import Order
from apps.orders.services import create_order


@pytest.mark.django_db(transaction=True)
def test_parallel_orders_never_oversell(catalog):
    variant = catalog["v2"]  # quantity == 1
    buyers = []
    for i in range(6):
        customer = Customer.objects.create(telegram_id=50_000 + i, first_name=f"B{i}")
        cart = Cart.objects.create(customer=customer)
        CartItem.objects.create(cart=cart, variant=variant, quantity=1)
        buyers.append(customer)

    barrier = threading.Barrier(len(buyers))
    results: list[str] = []
    lock = threading.Lock()

    def buy(customer):
        try:
            barrier.wait()
            create_order(
                customer, customer_name="Test", phone="+998901234567", delivery_method="PICKUP",
                idempotency_key=uuid.uuid4(),
            )
            outcome = "ok"
        except ServiceError as exc:
            outcome = exc.code
        finally:
            connections.close_all()
        with lock:
            results.append(outcome)

    threads = [threading.Thread(target=buy, args=(c,)) for c in buyers]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=30)

    assert results.count("ok") == 1
    assert results.count("stock_changed") == len(buyers) - 1
    assert Inventory.objects.get(variant=variant).quantity == 0
    assert Order.objects.count() == 1


@pytest.mark.django_db(transaction=True)
def test_database_rejects_negative_stock(catalog):
    from django.db import IntegrityError, transaction

    with pytest.raises(IntegrityError), transaction.atomic():
        Inventory.objects.filter(variant=catalog["v2"]).update(quantity=-1)
    assert connection.is_usable()
