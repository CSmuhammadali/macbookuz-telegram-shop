"""Base classes that fix authentication/permissions per audience.

* Public views: no auth needed (catalog browsing).
* Customer views: verified Telegram initData only.
* Staff views: session cookie + CSRF, role permissions declared per view.
"""

from apps.accounts.authentication import StaffSessionAuthentication, TelegramInitDataAuthentication
from apps.accounts.permissions import IsCustomer
from apps.staff.permissions import HasStaffPermission, IsStaff


class PublicMixin:
    authentication_classes: list = []
    permission_classes: list = []


class CustomerMixin:
    authentication_classes = [TelegramInitDataAuthentication]
    permission_classes = [IsCustomer]


class StaffMixin:
    authentication_classes = [StaffSessionAuthentication]
    permission_classes = [IsStaff, HasStaffPermission]
    required_permissions: str | dict | None = None
