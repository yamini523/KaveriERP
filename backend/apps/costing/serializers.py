from rest_framework import serializers
from .models import ProductionCostSheet


class ProductionCostSheetSerializer(serializers.ModelSerializer):
    run_number = serializers.CharField(source="production_run.run_number", read_only=True)
    run_date = serializers.DateField(source="production_run.run_date", read_only=True)
    finished_product_name = serializers.CharField(source="production_run.finished_product.name", read_only=True)
    bom_version = serializers.CharField(source="production_run.bom.version_label", read_only=True)

    class Meta:
        model = ProductionCostSheet
        fields = [
            "id",
            "production_run",
            "run_number",
            "run_date",
            "finished_product_name",
            "bom_version",
            "raw_material_cost",
            "packaging_cost",
            "damaged_packaging_cost",
            "labour_cost",
            "utility_cost",
            "total_production_cost",
            "good_output_qty",
            "cost_per_good_packet",
            "selling_price_per_packet",
            "estimated_gross_margin_per_packet",
            "estimated_gross_margin_pct",
            "methodology_notes",
            "updated_at",
        ]


class OverheadAllocationInputSerializer(serializers.Serializer):
    labour_cost = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0)
    utility_cost = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0)
    methodology_notes = serializers.CharField(required=False, allow_blank=True, default="")
