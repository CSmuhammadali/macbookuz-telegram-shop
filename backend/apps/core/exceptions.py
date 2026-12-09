import logging

from django.core.exceptions import PermissionDenied, ValidationError as DjangoValidationError
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger("apps.api")


class ServiceError(Exception):
    """Business-rule violation raised by service functions."""

    status_code = status.HTTP_400_BAD_REQUEST

    def __init__(self, code: str, message: str, details=None, status_code: int | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.details = details
        if status_code:
            self.status_code = status_code


_DEFAULT_MESSAGES = {
    "not_authenticated": "Avtorizatsiya talab qilinadi.",
    "authentication_failed": "Avtorizatsiya muvaffaqiyatsiz.",
    "permission_denied": "Bu amal uchun ruxsat yo'q.",
    "not_found": "Topilmadi.",
    "throttled": "Juda ko'p so'rov. Birozdan so'ng qayta urinib ko'ring.",
    "invalid": "Kiritilgan ma'lumotlarda xatolik bor.",
    "method_not_allowed": "Bu usulga ruxsat berilmagan.",
    "parse_error": "So'rov formati noto'g'ri.",
    "unsupported_media_type": "Fayl turi qo'llab-quvvatlanmaydi.",
}


def _error(code: str, message: str, details=None, http_status=400, headers=None):
    body = {"error": {"code": code, "message": message}}
    if details is not None:
        body["error"]["details"] = details
    return Response(body, status=http_status, headers=headers)


def api_exception_handler(exc, context):
    """Uniform error envelope: {"error": {"code", "message", "details"?}}."""
    if isinstance(exc, ServiceError):
        return _error(exc.code, exc.message, exc.details, exc.status_code)
    if isinstance(exc, DjangoValidationError):
        exc = exceptions.ValidationError(exc.message_dict if hasattr(exc, "message_dict") else exc.messages)
    elif isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, PermissionDenied):
        exc = exceptions.PermissionDenied()

    response = exception_handler(exc, context)
    if response is None:
        logger.exception("Unhandled API error", exc_info=exc)
        return _error("server_error", "Kutilmagan xatolik yuz berdi. Iltimos, qayta urinib ko'ring.", http_status=500)

    if isinstance(exc, exceptions.ValidationError):
        return _error("invalid", _DEFAULT_MESSAGES["invalid"], response.data, response.status_code)

    code = getattr(exc, "default_code", "error")
    if isinstance(exc.detail, dict) and "code" in exc.detail:
        code = str(exc.detail["code"])
    message = _DEFAULT_MESSAGES.get(code)
    if not message:
        message = str(exc.detail) if not isinstance(exc.detail, (dict, list)) else "Xatolik."
    headers = {k: v for k, v in response.items() if k in ("Retry-After", "WWW-Authenticate")}
    return _error(code, message, http_status=response.status_code, headers=headers)
