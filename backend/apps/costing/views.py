from django.shortcuts import get_object_or_404
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminOrSupervisor, IsAdminOrSupervisorOrOwner
from apps.production.models import ProductionRun
from .models import ProductionCostSheet
from .serializers import OverheadAllocationInputSerializer, ProductionCostSheetSerializer
from .services import upsert_cost_sheet_for_run


class ProductionCostSheetViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = ProductionCostSheet.objects.select_related(
        "production_run", "production_run__finished_product", "production_run__bom"
    ).all()
    serializer_class = ProductionCostSheetSerializer
    permission_classes = [IsAdminOrSupervisorOrOwner]
    filterset_fields = ["production_run__finished_product", "production_run"]
    search_fields = ["production_run__run_number", "production_run__finished_product__name"]

    @action(
        detail=False,
        methods=["post"],
        url_path=r"runs/(?P<run_id>\d+)/allocate-overheads",
        permission_classes=[IsAdminOrSupervisor],
    )
    def allocate_overheads(self, request, run_id=None):
        run = get_object_or_404(ProductionRun, pk=run_id)
        serializer = OverheadAllocationInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        sheet = upsert_cost_sheet_for_run(
            run=run,
            labour_cost=data["labour_cost"],
            utility_cost=data["utility_cost"],
            user=request.user,
            methodology_notes=data.get("methodology_notes", ""),
        )
        return Response(ProductionCostSheetSerializer(sheet).data)
