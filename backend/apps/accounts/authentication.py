import logging
from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework import authentication, exceptions

from apps.customers.models import Customer

from .telegram import InitDataError, TelegramUser, parse_user, validate_init_data

logger = logging.getLogger(__name__)

_PROFILE_FIELDS = ("first_name", "last_name", "username", "photo_url", "language_code", "is_premium")


def upsert_customer(tg_user: TelegramUser) -> Customer:
    customer, created = Customer.objects.get_or_create(
        telegram_id=tg_user.id,
        defaults={field: getattr(tg_user, field) for field in _PROFILE_FIELDS} | {"last_seen_at": timezone.now()},
    )
    if created:
        return customer
    changed = [f for f in _PROFILE_FIELDS if getattr(customer, f) != getattr(tg_user, f)]
    stale = not customer.last_seen_at or timezone.now() - customer.last_seen_at > timedelta(minutes=5)
    if changed or stale:
        for field in changed:
            setattr(customer, field, getattr(tg_user, field))
        customer.last_seen_at = timezone.now()
        customer.save(update_fields=[*changed, "last_seen_at"])
    return customer


class TelegramInitDataAuthentication(authentication.BaseAuthentication):
    """``Authorization: tma <initData>`` — verified on every request.

    The user id always comes from the signed payload, never from a client field.
    """

    keyword = "tma"

    def authenticate(self, request):
        header = request.headers.get("Authorization", "")
        scheme, _, credentials = header.partition(" ")
        scheme = scheme.lower()

        if scheme == "dev":
            return self._dev_authenticate()
        if scheme != self.keyword or not credentials:
            return None

        try:
            data = validate_init_data(
                credentials.strip(), settings.TELEGRAM_BOT_TOKEN, settings.TELEGRAM_INIT_DATA_MAX_AGE
            )
            tg_user = parse_user(data)
        except InitDataError as exc:
            logger.info("Rejected Telegram initData", extra={"reason": str(exc)})
            raise exceptions.AuthenticationFailed("invalid_init_data") from exc

        customer = upsert_customer(tg_user)
        if customer.is_blocked:
            raise exceptions.PermissionDenied()
        return customer, data

    def _dev_authenticate(self):
        if not (settings.DEBUG and settings.ALLOW_DEV_AUTH):
            raise exceptions.AuthenticationFailed("dev_auth_disabled")
        tg_user = TelegramUser(
            id=settings.DEV_TELEGRAM_USER_ID,
            first_name="Dev",
            last_name="Mijoz",
            username="dev_customer",
            language_code="uz",
            photo_url="",
            is_premium=False,
        )
        return upsert_customer(tg_user), {"dev": True}

    def authenticate_header(self, request):
        return self.keyword


class StaffSessionAuthentication(authentication.SessionAuthentication):
    """Session cookie auth for the dashboard (CSRF enforced by DRF)."""
