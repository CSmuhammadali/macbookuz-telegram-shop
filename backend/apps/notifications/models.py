from django.db import models


class Notification(models.Model):
    """Outbox row for a Telegram message; delivered by the notifications worker."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        SENDING = "SENDING", "Sending"
        SENT = "SENT", "Sent"
        FAILED = "FAILED", "Failed"

    class Kind(models.TextChoices):
        ORDER_CREATED = "ORDER_CREATED", "Order created (customer)"
        ORDER_STATUS = "ORDER_STATUS", "Order status changed (customer)"
        STAFF_NEW_ORDER = "STAFF_NEW_ORDER", "New order alert (staff)"

    kind = models.CharField(max_length=20, choices=Kind.choices)
    chat_id = models.CharField(max_length=32)
    text = models.TextField()
    reply_markup = models.JSONField(null=True, blank=True)
    order = models.ForeignKey("orders.Order", on_delete=models.SET_NULL, null=True, blank=True)

    status = models.CharField(max_length=8, choices=Status.choices, default=Status.PENDING, db_index=True)
    attempts = models.PositiveSmallIntegerField(default=0)
    last_error = models.CharField(max_length=500, blank=True)
    next_attempt_at = models.DateTimeField(db_index=True)
    claimed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at", "id"]
