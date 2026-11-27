from rest_framework import serializers
from .models import PaymentReceipt


class PaymentReceiptSerializer(serializers.ModelSerializer):
    invoice_number = serializers.CharField(source="invoice.invoice_number", read_only=True)
    invoice_grand_total = serializers.DecimalField(
        source="invoice.grand_total", max_digits=14, decimal_places=2, read_only=True
    )
    invoice_outstanding = serializers.DecimalField(
        source="invoice.outstanding_amount", max_digits=14, decimal_places=2, read_only=True
    )
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    recorded_by_name = serializers.CharField(source="recorded_by.full_name", read_only=True, default="")

    class Meta:
        model = PaymentReceipt
        fields = [
            "id",
            "receipt_number",
            "invoice",
            "invoice_number",
            "invoice_grand_total",
            "invoice_outstanding",
            "customer",
            "customer_name",
            "payment_date",
            "amount",
            "payment_mode",
            "reference_no",
            "notes",
            "recorded_by_name",
            "created_at",
        ]


class PaymentCreateSerializer(serializers.Serializer):
    invoice = serializers.IntegerField()
    payment_date = serializers.DateField()
    amount = serializers.DecimalField(max_digits=14, decimal_places=2)
    payment_mode = serializers.ChoiceField(choices=PaymentReceipt.Mode.choices, default=PaymentReceipt.Mode.NEFT)
    reference_no = serializers.CharField(required=False, allow_blank=True, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")
