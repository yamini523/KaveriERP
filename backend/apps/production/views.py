from decimal import Decimal
import math
from django.db.models import Sum
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminOrSupervisor, IsAdminOrSupervisorOrOwner
from apps.inventory.models import StockBalance
from apps.sales.models import SalesOrder, SalesOrderItem
from .models import BOM, ProductionRun
from .serializers import (
    BOMCreateSerializer,
    BOMSerializer,
    ProductionRunCreateSerializer,
    ProductionRunPostSerializer,
    ProductionRunSerializer,
)
from .services import create_bom, create_production_run, post_production_run


class BOMViewSet(viewsets.ModelViewSet):
    queryset = BOM.objects.select_related("finished_product", "output_uom").prefetch_related(
        "items", "items__material", "items__uom"
    )
    serializer_class = BOMSerializer
    filterset_fields = ["finished_product", "is_active"]
    search_fields = ["finished_product__name", "version_label"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsAuthenticated()]
        return [IsAdminOrSupervisor()]

    def create(self, request, *args, **kwargs):
        serializer = BOMCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        bom = create_bom(
            finished_product=data["finished_product"],
            version_label=data.get("version_label", ""),
            batch_size=data["batch_size"],
            expected_output_qty=data["expected_output_qty"],
            output_uom=data["output_uom"],
            variance_tolerance_pct=data["variance_tolerance_pct"],
            items_data=data["items"],
            notes=data.get("notes", ""),
            user=request.user,
        )
        return Response(BOMSerializer(bom).data, status=status.HTTP_201_CREATED)


class ProductionRunViewSet(viewsets.ModelViewSet):
    queryset = ProductionRun.objects.select_related(
        "bom", "finished_product", "cost_sheet"
    ).prefetch_related("consumptions", "consumptions__material", "consumptions__uom")
    serializer_class = ProductionRunSerializer
    filterset_fields = ["status", "finished_product", "is_variance_flagged", "run_date"]
    search_fields = ["run_number", "finished_product__name", "notes"]
    http_method_names = ["get", "post", "head", "options"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsAdminOrSupervisorOrOwner()]
        return [IsAdminOrSupervisor()]

    def create(self, request, *args, **kwargs):
        serializer = ProductionRunCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        run = create_production_run(
            bom=data["bom"],
            run_date=data["run_date"],
            planned_batches=data["planned_batches"],
            notes=data.get("notes", ""),
            user=request.user,
        )
        return Response(ProductionRunSerializer(run).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], permission_classes=[IsAdminOrSupervisor])
    def post_run(self, request, pk=None):
        serializer = ProductionRunPostSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        run = post_production_run(
            run_id=int(pk),
            actual_good_output=data["actual_good_output"],
            damaged_packaging_qty=data["damaged_packaging_qty"],
            cartons_used=data["cartons_used"],
            consumptions_data=data.get("consumptions", []),
            labour_cost=data["labour_cost"],
            utility_cost=data["utility_cost"],
            notes=data.get("notes", ""),
            user=request.user,
        )
        return Response(ProductionRunSerializer(run).data)

    @action(detail=False, methods=["get"], permission_classes=[IsAdminOrSupervisorOrOwner])
    def planning_suggestions(self, request):
        pending_demand = (
            SalesOrderItem.objects.filter(
                sales_order__status__in=[SalesOrder.Status.SUBMITTED, SalesOrder.Status.APPROVED]
            )
            .values("product", "product__name", "product__sku", "uom__code")
            .annotate(total_requested=Sum("quantity"))
        )
        suggestions = []
        for row in pending_demand:
            bal = StockBalance.objects.filter(product_id=row["product"]).first()
            available = bal.quantity_on_hand if bal else Decimal("0.000")
            requested = row["total_requested"] or Decimal("0.000")
            shortfall = max(Decimal("0.000"), requested - available)
            if shortfall > Decimal("0.000"):
                active_bom = BOM.objects.filter(finished_product_id=row["product"], is_active=True).first()
                recommended_batches = 0
                if active_bom and active_bom.expected_output_qty > Decimal("0.000"):
                    recommended_batches = math.ceil(shortfall / active_bom.expected_output_qty)
                suggestions.append(
                    {
                        "product_id": row["product"],
                        "product_sku": row["product__sku"],
                        "product_name": row["product__name"],
                        "uom_code": row["uom__code"],
                        "pending_order_qty": str(requested),
                        "available_fg_qty": str(available),
                        "shortfall_qty": str(shortfall),
                        "active_bom_id": active_bom.id if active_bom else None,
                        "expected_per_batch": str(active_bom.expected_output_qty) if active_bom else "0",
                        "recommended_batches": recommended_batches,
                    }
                )
        return Response({"results": suggestions})
