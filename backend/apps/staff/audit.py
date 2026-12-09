import logging

from .models import AuditLog

logger = logging.getLogger("apps.audit")


def client_ip(request) -> str | None:
    # Behind nginx the real address arrives in X-Real-IP (set by our own proxy config).
    ip = request.META.get("HTTP_X_REAL_IP") or request.META.get("REMOTE_ADDR")
    return ip or None


def record(request, action: str, entity=None, summary: str = "", changes: dict | None = None, actor=None) -> AuditLog:
    from apps.accounts.models import User

    candidate = actor or getattr(request, "user", None)
    staff = candidate if isinstance(candidate, User) and candidate.is_authenticated else None
    entry = AuditLog.objects.create(
        actor=staff,
        actor_name=staff.username if staff else "",
        action=action,
        entity_type=entity.__class__.__name__ if entity is not None else "",
        entity_id=str(getattr(entity, "pk", "") or "") if entity is not None else "",
        summary=summary[:300],
        changes=changes or {},
        ip_address=client_ip(request) if request is not None else None,
    )
    logger.info("audit", extra={"action": action, "entity": entry.entity_type, "entity_id": entry.entity_id})
    return entry


def diff(instance, data: dict, fields) -> dict:
    """{field: [old, new]} for the given fields whose values change."""
    changes = {}
    for field in fields:
        if field in data and getattr(instance, field) != data[field]:
            changes[field] = [_plain(getattr(instance, field)), _plain(data[field])]
    return changes


def _plain(value):
    if hasattr(value, "pk"):
        return value.pk
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return str(value)
