from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import generics, serializers, status
from rest_framework.response import Response

from apps.accounts.models import Role, User
from apps.core.api import StaffMixin
from apps.core.exceptions import ServiceError

from . import audit
from .models import AuditLog
from .permissions import AUDIT_VIEW, ROLE_PERMISSIONS, STAFF_MANAGE


class StaffUserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, allow_blank=True, trim_whitespace=False)
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "username", "first_name", "last_name", "phone", "role", "is_active", "password", "permissions",
            "last_login", "date_joined",
        ]
        read_only_fields = ["last_login", "date_joined"]

    def get_permissions(self, obj):
        return sorted(ROLE_PERMISSIONS.get(obj.role, []))

    def validate_password(self, value):
        if not value:
            return value
        try:
            validate_password(value, self.instance)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages)) from exc
        return value

    def validate(self, attrs):
        if self.instance is None and not attrs.get("password"):
            raise serializers.ValidationError({"password": ["Yangi xodim uchun parol kiriting."]})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", "")
        user = super().update(instance, validated_data)
        if password:
            user.set_password(password)
            user.save(update_fields=["password"])
        return user


def _ensure_superadmin_remains(target: User, new_role: str, new_active: bool):
    if target.role == Role.SUPERADMIN and target.is_active and (new_role != Role.SUPERADMIN or not new_active):
        others = User.objects.filter(role=Role.SUPERADMIN, is_active=True).exclude(pk=target.pk)
        if not others.exists():
            raise ServiceError("last_superadmin", "Kamida bitta faol superadmin qolishi kerak.", status_code=409)


class StaffList(StaffMixin, generics.ListCreateAPIView):
    serializer_class = StaffUserSerializer
    required_permissions = STAFF_MANAGE
    pagination_class = None

    def get_queryset(self):
        return User.objects.order_by("role", "username")

    def perform_create(self, serializer):
        user = serializer.save()
        audit.record(self.request, "staff.created", user, summary=f"{user.username} ({user.role})")


class StaffDetail(StaffMixin, generics.RetrieveUpdateAPIView):
    serializer_class = StaffUserSerializer
    required_permissions = STAFF_MANAGE
    queryset = User.objects.all()

    @transaction.atomic
    def perform_update(self, serializer):
        target = serializer.instance
        data = serializer.validated_data
        new_role = data.get("role", target.role)
        new_active = data.get("is_active", target.is_active)
        if target.pk == self.request.user.pk and (new_role != target.role or not new_active):
            raise ServiceError("self_change", "O'z rolingizni o'zgartirib yoki hisobingizni o'chirib bo'lmaydi.")
        _ensure_superadmin_remains(target, new_role, new_active)
        changes = audit.diff(target, data, ["role", "is_active", "username"])
        if data.get("password"):
            changes["password"] = ["***", "***"]
        user = serializer.save()
        audit.record(self.request, "staff.updated", user, summary=user.username, changes=changes)

    def destroy(self, request, *args, **kwargs):
        return Response(status=status.HTTP_405_METHOD_NOT_ALLOWED)


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = ["id", "actor_name", "action", "entity_type", "entity_id", "summary", "changes", "ip_address",
                  "created_at"]


class AuditLogList(StaffMixin, generics.ListAPIView):
    serializer_class = AuditLogSerializer
    required_permissions = AUDIT_VIEW

    def get_queryset(self):
        qs = AuditLog.objects.all()
        params = self.request.query_params
        if action := params.get("action"):
            qs = qs.filter(action__startswith=action[:40])
        if actor := params.get("actor"):
            qs = qs.filter(actor_name__iexact=actor[:150])
        if entity := params.get("entity_type"):
            qs = qs.filter(entity_type=entity[:40])
        return qs.order_by("-created_at")
