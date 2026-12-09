import re

from rest_framework import serializers

_DIGITS = re.compile(r"\D+")


def normalize_phone(raw: str) -> str:
    """Return a phone number in +<digits> form; Uzbek local numbers get +998."""
    value = (raw or "").strip()
    digits = _DIGITS.sub("", value)
    if len(digits) == 9:
        digits = "998" + digits
    if digits.startswith("998") and len(digits) == 12:
        return "+" + digits
    if value.startswith("+") and 10 <= len(digits) <= 15:
        return "+" + digits
    raise serializers.ValidationError("Telefon raqami noto'g'ri. Masalan: +998 90 123 45 67")
