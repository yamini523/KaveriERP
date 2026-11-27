from rest_framework import serializers
from .models import StockBalance, StockLedger


class StockBalanceSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    item_type = serializers.CharField(source="product.item_type", read_only=True)
    uom_code = serializers.CharField(source="product.uom.code", read_only=True)
    reorder_level = serializers.DecimalField(source="product.reorder_level", max_digits=12, decimal_places=3, read_only=True)

    class Meta:
        model = StockBalance
        fields = [
            "id",
            "product",
            "product_sku",
            "product_name",
            "item_type",
            "uom_code",
            "quantity_on_hand",
            "weighted_avg_cost",
            "total_value",
            "reorder_level",
            "updated_at",
        ]


class StockLedgerSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    item_type = serializers.CharField(source="product.item_type", read_only=True)
    uom_code = serializers.CharField(source="product.uom.code", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default="System")

    class Meta:
        model = StockLedger
        fields = [
            "id",
            "product",
            "product_sku",
            "product_name",
            "item_type",
            "uom_code",
            "movement_type",
            "quantity_delta",
            "unit_cost",
            "total_cost",
            "balance_after",
            "avg_cost_after",
            "reference_type",
            "reference_id",
            "reference_number",
            "notes",
            "created_by_name",
            "created_at",
        ]
        read_only_fields = fields


class ControlledAdjustmentSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    quantity_delta = serializers.DecimalField(max_digits=14, decimal_places=3)
    unit_cost = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True)
    reason = serializers.CharField(max_length=255)
    allow_negative = serializers.BooleanField(default=False)
