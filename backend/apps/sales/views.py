from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import User
from apps.accounts.permissions import HasAnyRole, IsAdminRole
from .models import SalesOrder
from .serializers import (
    RejectOrderSerializer,
    SalesOrderCreateSerializer,
    SalesOrderEditSerializer,
    SalesOrderSerializer,
)
from .services import (
    approve_sales_order,
    check_order_stock_availability,
    create_sales_order,
    dispatch_sales_order,
    edit_submitted_sales_order,
    reject_sales_order,
)


class IsSalesmanOrAdmin(HasAnyRole):
    allowed_roles = (User.Role.SALESMAN, User.Role.ADMIN)


class SalesOrderViewSet(viewsets.ModelViewSet):
    serializer_class = SalesOrderSerializer
    filterset_fields = ["status", "customer", "salesman", "order_date"]
    search_fields = ["order_number", "customer__name", "salesman__full_name"]
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        qs = SalesOrder.objects.select_related("customer", "salesman", "tax_invoice").prefetch_related(
            "items", "items__product", "items__uom"
        )
        user = self.request.user
        if user.role == User.Role.SALESMAN:
            return qs.filter(salesman=user)
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve", "stock_check"):
            return [IsAuthenticated()]
        if self.action == "create":
            return [IsSalesmanOrAdmin()]
        return [IsAdminRole()]

    def create(self, request, *args, **kwargs):
        serializer = SalesOrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        order = create_sales_order(
            customer=data["customer"],
            salesman=request.user,
            order_date=data["order_date"],
            items_data=data["items"],
            notes=data.get("notes", ""),
        )
        return Response(SalesOrderSerializer(order).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"])
    def stock_check(self, request, pk=None):
        order = self.get_object()
        return Response(check_order_stock_availability(order))

    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    def verify_edit(self, request, pk=None):
        serializer = SalesOrderEditSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        order = edit_submitted_sales_order(
            order_id=int(pk),
            items_updates=data["items"],
            notes=data.get("notes"),
            user=request.user,
        )
        return Response(SalesOrderSerializer(order).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    def approve(self, request, pk=None):
        order = approve_sales_order(order_id=int(pk), user=request.user)
        return Response(SalesOrderSerializer(order).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    def reject(self, request, pk=None):
        serializer = RejectOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = reject_sales_order(order_id=int(pk), reason=serializer.validated_data["reason"], user=request.user)
        return Response(SalesOrderSerializer(order).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    def dispatch_order(self, request, pk=None):
        order = dispatch_sales_order(order_id=int(pk), user=request.user)
        return Response(SalesOrderSerializer(order).data)
