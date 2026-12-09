import logging
from datetime import timedelta
from html import escape

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.core.formatting import format_money
from apps.core.models import StoreSettings

from . import telegram_client
from .models import Notification

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 6
CLAIM_TIMEOUT = timedelta(minutes=5)

_TEXT = {
    "uz": {
        "created_title": "Buyurtmangiz qabul qilindi",
        "order": "Buyurtma",
        "total": "Jami",
        "delivery_agreed": "yetkazib berish narxi alohida kelishiladi",
        "created_footer": "Tez orada menejerimiz siz bilan bog'lanib, to'lov va yetkazib berishni kelishib oladi.",
        "status_title": "Buyurtma holati yangilandi",
        "view": "Buyurtmani ko'rish",
        "statuses": {
            "NEW": ("Yangi", "Buyurtmangiz qabul qilindi."),
            "CONFIRMED": ("Tasdiqlandi", "Buyurtmangiz tasdiqlandi."),
            "PROCESSING": ("Tayyorlanmoqda", "Buyurtmangiz tayyorlanmoqda."),
            "READY": ("Tayyor", "Buyurtmangiz tayyor. Menejerimiz yetkazib berish yoki olib ketish vaqtini aytadi."),
            "COMPLETED": ("Yakunlandi", "Xaridingiz uchun rahmat!"),
            "CANCELLED": ("Bekor qilindi", "Buyurtmangiz bekor qilindi."),
        },
    },
    "ru": {
        "created_title": "Ваш заказ принят",
        "order": "Заказ",
        "total": "Итого",
        "delivery_agreed": "стоимость доставки согласуется отдельно",
        "created_footer": "Менеджер скоро свяжется с вами, чтобы согласовать оплату и доставку.",
        "status_title": "Статус заказа обновлён",
        "view": "Открыть заказ",
        "statuses": {
            "NEW": ("Новый", "Ваш заказ принят."),
            "CONFIRMED": ("Подтверждён", "Ваш заказ подтверждён."),
            "PROCESSING": ("Готовится", "Ваш заказ готовится."),
            "READY": ("Готов", "Ваш заказ готов. Менеджер сообщит время доставки или самовывоза."),
            "COMPLETED": ("Завершён", "Спасибо за покупку!"),
            "CANCELLED": ("Отменён", "Ваш заказ отменён."),
        },
    },
}


def _order_button(order, lang: str) -> dict | None:
    if not settings.MINIAPP_URL.startswith("https://"):
        return None
    url = f"{settings.MINIAPP_URL.rstrip('/')}/orders/{order.number}"
    return {"inline_keyboard": [[{"text": _TEXT[lang]["view"], "web_app": {"url": url}}]]}


def _enqueue(kind: str, chat_id, text: str, order=None, reply_markup=None) -> Notification:
    return Notification.objects.create(
        kind=kind,
        chat_id=str(chat_id),
        text=text,
        order=order,
        reply_markup=reply_markup,
        next_attempt_at=timezone.now(),
    )


def _items_block(order) -> str:
    lines = []
    for item in order.items.all():
        label = f" ({escape(item.variant_label)})" if item.variant_label else ""
        lines.append(f"• {escape(item.product_name)}{label} × {item.quantity}")
    return "\n".join(lines)


def enqueue_order_created(order) -> None:
    store = StoreSettings.load()
    lang = order.language if order.language in _TEXT else "uz"
    t = _TEXT[lang]
    currency = store.currency_label_ru if lang == "ru" else store.currency_label
    total_line = f"{t['total']}: <b>{format_money(order.total, currency)}</b>"
    if order.delivery_method == "DELIVERY" and order.delivery_fee is None:
        total_line += f"\n<i>({t['delivery_agreed']})</i>"
    text = (
        f"<b>{t['created_title']}</b>\n\n"
        f"{t['order']}: <b>{escape(order.number)}</b>\n"
        f"{_items_block(order)}\n\n{total_line}\n\n{t['created_footer']}"
    )
    _enqueue(Notification.Kind.ORDER_CREATED, order.customer.telegram_id, text, order, _order_button(order, lang))

    if store.orders_chat_id:
        method = "Yetkazib berish" if order.delivery_method == "DELIVERY" else "Do'kondan olib ketish"
        staff_text = (
            f"<b>Yangi buyurtma {escape(order.number)}</b>\n\n"
            f"Mijoz: {escape(order.customer_name)}\n"
            f"Telefon: {escape(order.phone)}\n"
            f"Usul: {method}\n"
            + (f"Manzil: {escape(order.address)}\n" if order.address else "")
            + (f"Izoh: {escape(order.customer_note)}\n" if order.customer_note else "")
            + f"\n{_items_block(order)}\n\nJami: <b>{format_money(order.total, store.currency_label)}</b>"
        )
        markup = None
        admin_url = getattr(settings, "ADMIN_URL", "")
        if admin_url.startswith("https://"):
            markup = {
                "inline_keyboard": [[{"text": "Panelda ochish", "url": f"{admin_url.rstrip('/')}/orders/{order.number}"}]]
            }
        _enqueue(Notification.Kind.STAFF_NEW_ORDER, store.orders_chat_id, staff_text, order, markup)


def enqueue_status_changed(order) -> None:
    lang = order.language if order.language in _TEXT else "uz"
    t = _TEXT[lang]
    title, description = t["statuses"][order.status]
    text = (
        f"<b>{t['status_title']}</b>\n\n"
        f"{t['order']}: <b>{escape(order.number)}</b>\n"
        f"<b>{title}</b>. {description}"
    )
    if order.status == "CANCELLED" and order.cancel_reason:
        text += f"\n\n<i>{escape(order.cancel_reason)}</i>"
    _enqueue(Notification.Kind.ORDER_STATUS, order.customer.telegram_id, text, order, _order_button(order, lang))


def claim_batch(limit: int = 20) -> list[Notification]:
    now = timezone.now()
    with transaction.atomic():
        rows = list(
            Notification.objects.select_for_update(skip_locked=True)
            .filter(
                Q(status=Notification.Status.PENDING, next_attempt_at__lte=now)
                | Q(status=Notification.Status.SENDING, claimed_at__lt=now - CLAIM_TIMEOUT)
            )
            .order_by("next_attempt_at", "id")[:limit]
        )
        ids = [row.pk for row in rows]
        Notification.objects.filter(pk__in=ids).update(status=Notification.Status.SENDING, claimed_at=now)
    return rows


def deliver(notification: Notification) -> Notification:
    result = telegram_client.send_message(notification.chat_id, notification.text, notification.reply_markup)
    notification.attempts += 1
    if result.ok:
        notification.status = Notification.Status.SENT
        notification.sent_at = timezone.now()
        notification.last_error = ""
    elif result.retryable and notification.attempts < MAX_ATTEMPTS:
        delay = result.retry_after or min(2 ** notification.attempts * 5, 600)
        notification.status = Notification.Status.PENDING
        notification.next_attempt_at = timezone.now() + timedelta(seconds=delay)
        notification.last_error = result.error[:500]
    else:
        notification.status = Notification.Status.FAILED
        notification.last_error = result.error[:500]
        logger.warning("Notification failed", extra={"notification_id": notification.pk, "error": result.error})
    notification.save(update_fields=["status", "attempts", "sent_at", "last_error", "next_attempt_at"])
    return notification


def process_pending(limit: int = 20) -> int:
    batch = claim_batch(limit)
    for notification in batch:
        deliver(notification)
    return len(batch)
