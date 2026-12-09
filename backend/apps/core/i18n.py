"""Tiny content-translation helper.

Translatable model fields are stored as ``<field>`` (Uzbek, the default) and
``<field>_ru`` (optional Russian). Serializers call ``localized`` to pick the
right one, falling back to Uzbek when no translation exists.
"""

SUPPORTED = ("uz", "ru")
DEFAULT = "uz"


def get_language(request) -> str:
    if request is None:
        return DEFAULT
    lang = request.query_params.get("lang") if hasattr(request, "query_params") else None
    if not lang:
        header = request.headers.get("Accept-Language", "")
        lang = header.split(",")[0].split("-")[0].strip().lower()
    return lang if lang in SUPPORTED else DEFAULT


def localized(obj, field: str, lang: str) -> str:
    if lang != DEFAULT:
        value = getattr(obj, f"{field}_{lang}", "")
        if value:
            return value
    return getattr(obj, field, "")
