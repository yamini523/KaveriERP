from rest_framework import serializers
from apps.sales.serializers import SalesOrderItemReadSerializer
from .models import CreditNote, TaxInvoice


class CreditNoteSerializer(serializers.ModelSerializer):
    invoice_number = serializers.CharField(source="invoice.invoice_number", read_only=True)

    class Meta:
        model = CreditNote
        fields = [
            "id",
            "credit_note_number",
            "invoice",
            "invoice_number",
            "issue_date",
            "reason",
            "taxable_amount",
            "cgst_amount",
            "sgst_amount",
            "igst_amount",
            "total_amount",
            "created_at",
        ]


class TaxInvoiceSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    customer_gstin = serializers.CharField(source="customer.gstin", read_only=True)
    order_number = serializers.CharField(source="sales_order.order_number", read_only=True)
    order_status = serializers.CharField(source="sales_order.status", read_only=True)
    items = SalesOrderItemReadSerializer(source="sales_order.items", many=True, read_only=True)
    credit_notes = CreditNoteSerializer(many=True, read_only=True)

    class Meta:
        model = TaxInvoice
        fields = [
            "id",
            "invoice_number",
            "financial_year",
            "sales_order",
            "order_number",
            "order_status",
            "customer",
            "customer_name",
            "customer_gstin",
            "invoice_date",
            "supply_type",
            "place_of_supply",
            "taxable_amount",
            "cgst_amount",
            "sgst_amount",
            "igst_amount",
            "total_gst",
            "grand_total",
            "paid_amount",
            "outstanding_amount",
            "status",
            "cancellation_reason",
            "items",
            "credit_notes",
            "created_at",
        ]


class GenerateInvoiceInputSerializer(serializers.Serializer):
    sales_order_id = serializers.IntegerField()
    invoice_date = serializers.DateField(required=False, allow_null=True)


class CancelInvoiceInputSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500)
    issue_date = serializers.DateField(required=False, allow_null=True)
