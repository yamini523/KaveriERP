from rest_framework import serializers
from .models import GSTTaxSlab, PriceList, Product, UnitOfMeasure


class UnitOfMeasureSerializer(serializers.ModelSerializer):
    class Meta:
        model = UnitOfMeasure
        fields = ["id", "code", "name", "category", "base_unit_code", "multiplier_to_base"]


class GSTTaxSlabSerializer(serializers.ModelSerializer):
    class Meta:
        model = GSTTaxSlab
        fields = ["id", "name", "hsn_code", "rate_pct"]


class ProductSerializer(serializers.ModelSerializer):
    uom_code = serializers.CharField(source="uom.code", read_only=True)
    uom_name = serializers.CharField(source="uom.name", read_only=True)
    uom_category = serializers.CharField(source="uom.category", read_only=True)
    gst_rate_pct = serializers.DecimalField(
        source="gst_slab.rate_pct", max_digits=5, decimal_places=2, read_only=True, allow_null=True
    )
    hsn_code = serializers.CharField(source="gst_slab.hsn_code", read_only=True, allow_null=True)
    stock_on_hand = serializers.SerializerMethodField()
    weighted_avg_cost = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id",
            "sku",
            "name",
            "item_type",
            "pack_size",
            "uom",
            "uom_code",
            "uom_name",
            "uom_category",
            "gst_slab",
            "gst_rate_pct",
            "hsn_code",
            "selling_price",
            "standard_cost",
            "reorder_level",
            "packets_per_carton",
            "image_url",
            "is_active",
            "stock_on_hand",
            "weighted_avg_cost",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def get_stock_on_hand(self, obj):
        bal = getattr(obj, "stock_balance", None)
        return str(bal.quantity_on_hand) if bal else "0.000"

    def get_weighted_avg_cost(self, obj):
        bal = getattr(obj, "stock_balance", None)
        return str(bal.weighted_avg_cost) if bal else "0.0000"


class PriceListSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)

    class Meta:
        model = PriceList
        fields = [
            "id",
            "product",
            "product_name",
            "product_sku",
            "customer_type",
            "unit_price",
            "effective_from",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]
