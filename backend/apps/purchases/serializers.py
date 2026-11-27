from rest_framework import serializers
from apps.products.models import Product, UnitOfMeasure
from apps.suppliers.models import Supplier
from .models import PurchaseOrder, PurchaseOrderItem


class PurchaseOrderItemReadSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    item_type = serializers.CharField(source="product.item_type", read_only=True)
    uom_code = serializers.CharField(source="uom.code", read_only=True)

    class Meta:
        model = PurchaseOrderItem
        fields = [
            "id",
            "product",
            "product_sku",
            "product_name",
            "item_type",
            "quantity_ordered",
            "quantity_received",
            "uom",
            "uom_code",
            "unit_price",
            "line_total",
        ]


class PurchaseOrderSerializer(serializers.ModelSerializer):
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    supplier_code = serializers.CharField(source="supplier.code", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default="")
    received_by_name = serializers.CharField(source="received_by.full_name", read_only=True, default="")
    items = PurchaseOrderItemReadSerializer(many=True, read_only=True)

    class Meta:
        model = PurchaseOrder
        fields = [
            "id",
            "po_number",
            "supplier",
            "supplier_code",
            "supplier_name",
            "order_date",
            "expected_date",
            "status",
            "total_amount",
            "notes",
            "created_by_name",
            "received_by_name",
            "received_at",
            "items",
            "created_at",
        ]


class PurchaseOrderItemCreateSerializer(serializers.Serializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    quantity_ordered = serializers.DecimalField(max_digits=14, decimal_places=3)
    uom = serializers.PrimaryKeyRelatedField(queryset=UnitOfMeasure.objects.all(), required=False, allow_null=True)
    unit_price = serializers.DecimalField(max_digits=14, decimal_places=4)


class PurchaseOrderCreateSerializer(serializers.Serializer):
    supplier = serializers.PrimaryKeyRelatedField(queryset=Supplier.objects.filter(is_active=True))
    order_date = serializers.DateField()
    expected_date = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    receive_immediately = serializers.BooleanField(default=False)
    items = PurchaseOrderItemCreateSerializer(many=True)


class PurchaseReceiveItemSerializer(serializers.Serializer):
    item_id = serializers.IntegerField()
    quantity_received = serializers.DecimalField(max_digits=14, decimal_places=3)


class PurchaseReceiveSerializer(serializers.Serializer):
    items = PurchaseReceiveItemSerializer(many=True, required=False)
