from rest_framework import serializers
from apps.customers.models import Customer
from apps.products.models import Product, UnitOfMeasure
from .models import SalesOrder, SalesOrderItem
from .services import check_order_stock_availability


class SalesOrderItemReadSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    uom_code = serializers.CharField(source="uom.code", read_only=True)

    class Meta:
        model = SalesOrderItem
        fields = [
            "id",
            "product",
            "product_sku",
            "product_name",
            "quantity",
            "uom",
            "uom_code",
            "unit_price",
            "gst_rate_pct",
            "taxable_amount",
            "gst_amount",
            "line_total",
        ]


class SalesOrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    customer_state = serializers.CharField(source="customer.state", read_only=True)
    customer_type = serializers.CharField(source="customer.customer_type", read_only=True)
    salesman_name = serializers.CharField(source="salesman.full_name", read_only=True)
    invoice_id = serializers.SerializerMethodField()
    invoice_number = serializers.SerializerMethodField()
    stock_check = serializers.SerializerMethodField()
    items = SalesOrderItemReadSerializer(many=True, read_only=True)

    class Meta:
        model = SalesOrder
        fields = [
            "id",
            "order_number",
            "customer",
            "customer_name",
            "customer_state",
            "customer_type",
            "salesman",
            "salesman_name",
            "order_date",
            "status",
            "subtotal",
            "gst_total",
            "grand_total",
            "rejection_reason",
            "notes",
            "invoice_id",
            "invoice_number",
            "stock_check",
            "approved_at",
            "dispatched_at",
            "items",
            "created_at",
        ]

    def get_invoice_id(self, obj):
        inv = getattr(obj, "tax_invoice", None)
        return inv.id if inv else None

    def get_invoice_number(self, obj):
        inv = getattr(obj, "tax_invoice", None)
        return inv.invoice_number if inv else None

    def get_stock_check(self, obj):
        if obj.status in (SalesOrder.Status.SUBMITTED, SalesOrder.Status.APPROVED):
            return check_order_stock_availability(obj)
        return {"sufficient": True, "shortages": []}


class SalesOrderItemWriteSerializer(serializers.Serializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.filter(item_type=Product.ItemType.FINISHED_GOOD))
    quantity = serializers.DecimalField(max_digits=14, decimal_places=3)
    uom = serializers.PrimaryKeyRelatedField(queryset=UnitOfMeasure.objects.all(), required=False, allow_null=True)


class SalesOrderCreateSerializer(serializers.Serializer):
    customer = serializers.PrimaryKeyRelatedField(queryset=Customer.objects.filter(is_active=True))
    order_date = serializers.DateField()
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    items = SalesOrderItemWriteSerializer(many=True)


class RejectOrderSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500)


class SalesOrderItemEditSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    quantity = serializers.DecimalField(max_digits=14, decimal_places=3)
    unit_price = serializers.DecimalField(max_digits=12, decimal_places=2)


class SalesOrderEditSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True, allow_null=True, default=None)
    items = SalesOrderItemEditSerializer(many=True)
