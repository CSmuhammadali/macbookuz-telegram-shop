from datetime import timedelta
from unittest import mock

import httpx
import pytest
from django.utils import timezone

from apps.notifications import services
from apps.notifications.models import Notification

pytestmark = pytest.mark.django_db


def _notification(**kwargs):
    defaults = {"kind": "ORDER_STATUS", "chat_id": "42", "text": "<b>Salom</b>", "next_attempt_at": timezone.now()}
    return Notification.objects.create(**(defaults | kwargs))


def _response(status, body):
    return httpx.Response(status, json=body, request=httpx.Request("POST", "https://api.telegram.org/x"))


def test_successful_delivery():
    n = _notification()
    with mock.patch("httpx.post", return_value=_response(200, {"ok": True})) as post:
        assert services.process_pending() == 1
    n.refresh_from_db()
    assert n.status == "SENT" and n.attempts == 1 and n.sent_at
    payload = post.call_args.kwargs["json"]
    assert payload["chat_id"] == "42" and payload["parse_mode"] == "HTML"
    assert "/bot123456:TEST-token-for-unit-tests/sendMessage" in post.call_args.args[0]


def test_rate_limit_is_retried_later_and_blocked_user_fails():
    retry = _notification()
    blocked = _notification(chat_id="43")

    def fake_post(url, json, timeout):
        if json["chat_id"] == "42":
            return _response(429, {"ok": False, "description": "Too Many Requests", "parameters": {"retry_after": 30}})
        return _response(403, {"ok": False, "description": "Forbidden: bot was blocked by the user"})

    with mock.patch("httpx.post", side_effect=fake_post):
        services.process_pending()
    retry.refresh_from_db()
    blocked.refresh_from_db()
    assert retry.status == "PENDING" and retry.next_attempt_at > timezone.now() + timedelta(seconds=20)
    assert blocked.status == "FAILED" and "blocked" in blocked.last_error
    with mock.patch("httpx.post") as post:
        assert services.process_pending() == 0
        post.assert_not_called()


def test_network_errors_give_up_after_max_attempts():
    n = _notification(attempts=services.MAX_ATTEMPTS - 1)
    with mock.patch("httpx.post", side_effect=httpx.ConnectError("down")):
        services.process_pending()
    n.refresh_from_db()
    assert n.status == "FAILED"


def test_missing_token_fails_without_network(settings):
    settings.TELEGRAM_BOT_TOKEN = ""
    n = _notification()
    with mock.patch("httpx.post") as post:
        services.process_pending()
        post.assert_not_called()
    n.refresh_from_db()
    assert n.status == "FAILED"


def test_message_text_is_html_escaped(customer_client, catalog, django_capture_on_commit_callbacks):
    import uuid

    from apps.cart.services import add_item
    from apps.orders.services import create_order

    _, customer = customer_client()
    add_item(customer, catalog["v1"].pk, 1)
    with django_capture_on_commit_callbacks(execute=True):
        create_order(customer, customer_name="<script>x</script>", phone="+998901234567",
                     delivery_method="PICKUP", idempotency_key=uuid.uuid4())
    from apps.core.models import StoreSettings

    assert StoreSettings.load().orders_chat_id == ""
    created = Notification.objects.get(kind="ORDER_CREATED")
    assert "<script>" not in created.text
    assert created.reply_markup["inline_keyboard"][0][0]["web_app"]["url"].startswith("https://miniapp.example.test/orders/")
