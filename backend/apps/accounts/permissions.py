from rest_framework.permissions import BasePermission

from apps.customers.models import Customer


class IsCustomer(BasePermission):
    def has_permission(self, request, view) -> bool:
        return isinstance(request.user, Customer)
