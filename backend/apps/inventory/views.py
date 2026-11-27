from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminRole
from apps.products.models import Product
from .models import StockBalance, StockLedger
from .serializers import (
    ControlledAdjustmentSerializer,
    StockBalanceSerializer,
    StockLedgerSerializer,
)
from .services import apply_stock_movement, reconcile_balance_from_ledger


class StockBalanceViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = StockBalance.objects.select_related("product", "product__uom").all()
    serializer_class = StockBalanceSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["product__item_type", "product"]
    search_fields = ["product__name", "product__sku"]

    @action(detail=False, methods=["post"], permission_classes=[IsAdminRole], url_path="adjust")
    def controlled_adjustment(self, request):
        serializer = ControlledAdjustmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        product = get_object_or_404(Product, pk=data["product_id"])
        ledger = apply_stock_movement(
            product=product,
            movement_type=StockLedger.MovementType.CONTROLLED_ADJUSTMENT,
            quantity_delta=data["quantity_delta"],
            unit_cost=data.get("unit_cost"),
            reference_type="ControlledAdjustment",
            reference_id=None,
            reference_number=f"ADJ-{product.sku}",
            user=request.user,
            notes=data["reason"],
            allow_negative_adjustment=data.get("allow_negative", False),
        )
        return Response(StockLedgerSerializer(ledger).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"], permission_classes=[IsAuthenticated])
    def reconcile(self, request, pk=None):
        balance = self.get_object()
        ledger_sum = reconcile_balance_from_ledger(balance.product)
        return Response(
            {
                "product_id": balance.product.id,
                "product_name": balance.product.name,
                "balance_table_qty": str(balance.quantity_on_hand),
                "ledger_sum_qty": str(ledger_sum),
                "is_reconciled": balance.quantity_on_hand == ledger_sum,
            }
        )


class StockLedgerViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = StockLedger.objects.select_related("product", "product__uom", "created_by").all()
    serializer_class = StockLedgerSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["product", "product__item_type", "movement_type", "reference_type"]
    search_fields = ["product__name", "product__sku", "reference_number", "notes"]
