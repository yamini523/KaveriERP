from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminOrSupervisor, IsAdminOrSupervisorOrOwner
from .models import PurchaseOrder
from .serializers import PurchaseOrderCreateSerializer, PurchaseOrderSerializer, PurchaseReceiveSerializer
from .services import create_purchase_order, receive_purchase_order


class PurchaseOrderViewSet(viewsets.ModelViewSet):
    queryset = PurchaseOrder.objects.select_related("supplier", "created_by", "received_by").prefetch_related(
        "items", "items__product", "items__uom"
    )
    serializer_class = PurchaseOrderSerializer
    filterset_fields = ["status", "supplier", "order_date"]
    search_fields = ["po_number", "supplier__name", "notes"]
    http_method_names = ["get", "post", "head", "options"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsAdminOrSupervisorOrOwner()]
        return [IsAdminOrSupervisor()]

    def create(self, request, *args, **kwargs):
        serializer = PurchaseOrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        po = create_purchase_order(
            supplier=data["supplier"],
            order_date=data["order_date"],
            expected_date=data.get("expected_date"),
            notes=data.get("notes", ""),
            items_data=data["items"],
            user=request.user,
            receive_immediately=data.get("receive_immediately", False),
        )
        return Response(PurchaseOrderSerializer(po).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], permission_classes=[IsAdminOrSupervisor])
    def receive(self, request, pk=None):
        serializer = PurchaseReceiveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        items_map = None
        if serializer.validated_data.get("items"):
            items_map = {item["item_id"]: item["quantity_received"] for item in serializer.validated_data["items"]}
        po = receive_purchase_order(po_id=int(pk), received_items_map=items_map, user=request.user)
        return Response(PurchaseOrderSerializer(po).data)
