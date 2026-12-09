import logging

from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.api import PublicMixin, StaffMixin
from apps.core.exceptions import ServiceError
from apps.core.throttling import PrincipalScopedRateThrottle
from apps.staff import audit
from apps.staff.permissions import DASHBOARD_VIEW, permissions_for

from .authentication import StaffSessionAuthentication

logger = logging.getLogger(__name__)


def staff_payload(user) -> dict:
    return {
        "id": user.pk,
        "username": user.username,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "display_name": user.display_name,
        "role": user.role,
        "permissions": sorted(permissions_for(user)),
    }


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(PublicMixin, APIView):
    def get(self, request):
        return Response({"ok": True})


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(max_length=256, trim_whitespace=False)


@method_decorator(csrf_protect, name="dispatch")
class LoginView(PublicMixin, APIView):
    throttle_classes = [PrincipalScopedRateThrottle]
    throttle_scope = "admin_login"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(request, **serializer.validated_data)
        if user is None or not permissions_for(user):
            audit.record(request, "auth.login_failed", summary=f"username={serializer.validated_data['username'][:60]}")
            raise ServiceError("invalid_credentials", "Login yoki parol noto'g'ri.", status_code=401)
        login(request, user)
        audit.record(request, "auth.login", user, summary="Tizimga kirdi", actor=user)
        return Response(staff_payload(user))


class LogoutView(StaffMixin, APIView):
    required_permissions = DASHBOARD_VIEW

    def post(self, request):
        audit.record(request, "auth.logout", request.user, summary="Tizimdan chiqdi")
        logout(request)
        return Response({"ok": True})


class MeView(APIView):
    authentication_classes = [StaffSessionAuthentication]
    permission_classes: list = []

    def get(self, request):
        if not permissions_for(request.user):
            raise ServiceError("not_authenticated", "Avtorizatsiya talab qilinadi.", status_code=401)
        return Response(staff_payload(request.user))


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(trim_whitespace=False, min_length=10, max_length=256)


class PasswordChangeView(StaffMixin, APIView):
    required_permissions = DASHBOARD_VIEW

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        if not user.check_password(serializer.validated_data["current_password"]):
            raise ServiceError("invalid_password", "Joriy parol noto'g'ri.")
        try:
            validate_password(serializer.validated_data["new_password"], user)
        except Exception as exc:  # django ValidationError -> uniform API error
            raise ServiceError("weak_password", " ".join(getattr(exc, "messages", [str(exc)]))) from exc
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        update_session_auth_hash(request, user)
        audit.record(request, "auth.password_changed", user, summary="Parol o'zgartirildi")
        return Response({"ok": True})
