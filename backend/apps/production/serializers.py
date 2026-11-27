from decimal import Decimal
from rest_framework import serializers
from apps.costing.serializers import ProductionCostSheetSerializer
from apps.products.models import Product, UnitOfMeasure
from .models import BOM, BOMItem, MaterialConsumption, ProductionRun


class BOMItemReadSerializer(serializers.ModelSerializer):
    material_name = serializers.CharField(source="material.name", read_only=True)
    material_sku = serializers.CharField(source="material.sku", read_only=True)
    uom_code = serializers.CharField(source="uom.code", read_only=True)

    class Meta:
        model = BOMItem
        fields = ["id", "material", "material_sku", "material_name", "material_role", "standard_qty", "uom", "uom_code"]


class BOMSerializer(serializers.ModelSerializer):
    finished_product_name = serializers.CharField(source="finished_product.name", read_only=True)
    output_uom_code = serializers.CharField(source="output_uom.code", read_only=True)
    items = BOMItemReadSerializer(many=True, read_only=True)

    class Meta:
        model = BOM
        fields = [
            "id",
            "finished_product",
            "finished_product_name",
            "version_number",
            "version_label",
            "batch_size",
            "expected_output_qty",
            "output_uom",
            "output_uom_code",
            "variance_tolerance_pct",
            "is_active",
            "notes",
            "items",
            "created_at",
        ]


class BOMItemWriteSerializer(serializers.Serializer):
    material = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    material_role = serializers.ChoiceField(choices=BOMItem.MaterialRole.choices)
    standard_qty = serializers.DecimalField(max_digits=12, decimal_places=3)
    uom = serializers.PrimaryKeyRelatedField(queryset=UnitOfMeasure.objects.all(), required=False, allow_null=True)


class BOMCreateSerializer(serializers.Serializer):
    finished_product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.filter(item_type=Product.ItemType.FINISHED_GOOD))
    version_label = serializers.CharField(max_length=60, required=False, default="")
    batch_size = serializers.DecimalField(max_digits=10, decimal_places=3, default=Decimal("1.000"))
    expected_output_qty = serializers.DecimalField(max_digits=12, decimal_places=3)
    output_uom = serializers.PrimaryKeyRelatedField(queryset=UnitOfMeasure.objects.all())
    variance_tolerance_pct = serializers.DecimalField(max_digits=5, decimal_places=2, default=Decimal("3.00"))
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    items = BOMItemWriteSerializer(many=True)


class MaterialConsumptionReadSerializer(serializers.ModelSerializer):
    material_name = serializers.CharField(source="material.name", read_only=True)
    material_sku = serializers.CharField(source="material.sku", read_only=True)
    uom_code = serializers.CharField(source="uom.code", read_only=True)

    class Meta:
        model = MaterialConsumption
        fields = [
            "id",
            "material",
            "material_sku",
            "material_name",
            "material_role",
            "planned_qty",
            "actual_qty",
            "uom",
            "uom_code",
            "variance_qty",
            "variance_pct",
            "is_variance_flagged",
            "unit_cost_at_issue",
            "total_cost",
        ]


class ProductionRunSerializer(serializers.ModelSerializer):
    finished_product_name = serializers.CharField(source="finished_product.name", read_only=True)
    bom_version = serializers.CharField(source="bom.version_label", read_only=True)
    variance_tolerance_pct = serializers.DecimalField(
        source="bom.variance_tolerance_pct", max_digits=5, decimal_places=2, read_only=True
    )
    consumptions = MaterialConsumptionReadSerializer(many=True, read_only=True)
    cost_sheet = ProductionCostSheetSerializer(read_only=True)

    class Meta:
        model = ProductionRun
        fields = [
            "id",
            "run_number",
            "bom",
            "bom_version",
            "variance_tolerance_pct",
            "finished_product",
            "finished_product_name",
            "run_date",
            "planned_batches",
            "expected_output_qty",
            "actual_good_output",
            "damaged_packaging_qty",
            "cartons_used",
            "yield_variance_pct",
            "wastage_pct",
            "is_variance_flagged",
            "status",
            "notes",
            "consumptions",
            "cost_sheet",
            "posted_at",
            "created_at",
        ]


class ProductionRunCreateSerializer(serializers.Serializer):
    bom = serializers.PrimaryKeyRelatedField(queryset=BOM.objects.all())
    run_date = serializers.DateField()
    planned_batches = serializers.DecimalField(max_digits=10, decimal_places=3, default=Decimal("1.000"))
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class ProductionConsumptionInputSerializer(serializers.Serializer):
    material = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    actual_qty = serializers.DecimalField(max_digits=12, decimal_places=3)
    uom = serializers.PrimaryKeyRelatedField(queryset=UnitOfMeasure.objects.all(), required=False, allow_null=True)


class ProductionRunPostSerializer(serializers.Serializer):
    actual_good_output = serializers.DecimalField(max_digits=12, decimal_places=3)
    damaged_packaging_qty = serializers.DecimalField(max_digits=12, decimal_places=3, default=Decimal("0.000"))
    cartons_used = serializers.DecimalField(max_digits=12, decimal_places=3, default=Decimal("0.000"))
    labour_cost = serializers.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    utility_cost = serializers.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    consumptions = ProductionConsumptionInputSerializer(many=True, required=False, default=list)
