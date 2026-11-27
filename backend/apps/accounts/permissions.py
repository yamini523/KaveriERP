from rest_framework.permissions import BasePermission, SAFE_METHODS
from .models import User


class HasAnyRole(BasePermission):
    allowed_roles: tuple[str, ...] = ()

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        return user.role in self.allowed_roles


class IsAdminRole(HasAnyRole):
    allowed_roles = (User.Role.ADMIN,)


class IsSalesmanRole(HasAnyRole):
    allowed_roles = (User.Role.SALESMAN,)


class IsProductionSupervisorRole(HasAnyRole):
    allowed_roles = (User.Role.PRODUCTION_SUPERVISOR,)


class IsOwnerRole(HasAnyRole):
    allowed_roles = (User.Role.OWNER,)


class IsAdminOrOwner(HasAnyRole):
    allowed_roles = (User.Role.ADMIN, User.Role.OWNER)


class IsAdminOrSupervisor(HasAnyRole):
    allowed_roles = (User.Role.ADMIN, User.Role.PRODUCTION_SUPERVISOR)


class IsAdminOrSupervisorOrOwner(HasAnyRole):
    allowed_roles = (User.Role.ADMIN, User.Role.PRODUCTION_SUPERVISOR, User.Role.OWNER)


class IsMasterDataEditorOrReadOnly(BasePermission):
    """
    Any authenticated user can read master data.
    Only Admin (or Production Supervisor for BOM/production-linked endpoints) can write.
    """

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if request.method in SAFE_METHODS:
            return True
        return user.is_superuser or user.role == User.Role.ADMIN
