"""Role-based access control for the staff dashboard.

Permissions are explicit strings; each role gets an explicit set. Views declare
``required_permissions`` (a single string, or a dict per HTTP method).
"""

from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.accounts.models import Role, User

DASHBOARD_VIEW = "dashboard.view"
ANALYTICS_VIEW = "analytics.view"
CATALOG_VIEW = "catalog.view"
CATALOG_MANAGE = "catalog.manage"
INVENTORY_MANAGE = "inventory.manage"
ORDERS_VIEW = "orders.view"
ORDERS_MANAGE = "orders.manage"
CUSTOMERS_VIEW = "customers.view"
CUSTOMERS_MANAGE = "customers.manage"
PROMOTIONS_MANAGE = "promotions.manage"
SETTINGS_VIEW = "settings.view"
SETTINGS_MANAGE = "settings.manage"
STAFF_MANAGE = "staff.manage"
AUDIT_VIEW = "audit.view"

ALL_PERMISSIONS = frozenset(
    {
        DASHBOARD_VIEW, ANALYTICS_VIEW, CATALOG_VIEW, CATALOG_MANAGE, INVENTORY_MANAGE,
        ORDERS_VIEW, ORDERS_MANAGE, CUSTOMERS_VIEW, CUSTOMERS_MANAGE, PROMOTIONS_MANAGE,
        SETTINGS_VIEW, SETTINGS_MANAGE, STAFF_MANAGE, AUDIT_VIEW,
    }
)

ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    Role.SUPERADMIN: ALL_PERMISSIONS,
    Role.MANAGER: frozenset(
        {
            DASHBOARD_VIEW, ANALYTICS_VIEW, CATALOG_VIEW, CATALOG_MANAGE, INVENTORY_MANAGE,
            ORDERS_VIEW, ORDERS_MANAGE, CUSTOMERS_VIEW, CUSTOMERS_MANAGE, PROMOTIONS_MANAGE,
            SETTINGS_VIEW,
        }
    ),
    Role.OPERATOR: frozenset(
        {DASHBOARD_VIEW, CATALOG_VIEW, ORDERS_VIEW, ORDERS_MANAGE, CUSTOMERS_VIEW, SETTINGS_VIEW}
    ),
}


def permissions_for(user) -> frozenset[str]:
    if not isinstance(user, User) or not user.is_active:
        return frozenset()
    return ROLE_PERMISSIONS.get(user.role, frozenset())


def has_perm(user, permission: str) -> bool:
    return permission in permissions_for(user)


class IsStaff(BasePermission):
    """Active staff member with a known role."""

    def has_permission(self, request, view) -> bool:
        return bool(permissions_for(request.user))


class HasStaffPermission(BasePermission):
    def has_permission(self, request, view) -> bool:
        required = getattr(view, "required_permissions", None)
        if isinstance(required, dict):
            key = "SAFE" if request.method in SAFE_METHODS and "SAFE" in required else request.method
            required = required.get(key, required.get("*"))
        if required is None:
            # Fail closed: a staff view must declare what it needs.
            return False
        return has_perm(request.user, required)
