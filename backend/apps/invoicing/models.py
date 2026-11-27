from decimal import Decimal
from django.conf import settings
from django.db import models
from apps.customers.models import Customer
from apps.sales.models import SalesOrder


class TaxInvoice(models.Model):
    class SupplyType(models.TextChoices):
        INTRA_STATE = "INTRA_STATE", "Intra-State (CGST + SGST)"
        INTER_STATE = "INTER_STATE", "Inter-State (IGST)"

    class Status(models.TextChoices):
        POSTED = "POSTED", "Posted"
        PARTIALLY_PAID = "PARTIALLY_PAID", "Partially Paid"
        PAID = "PAID", "Paid"
        CANCELLED = "CANCELLED", "Cancelled (Credit Note Issued)"

    invoice_number = models.CharField(max_length=40, unique=True)
    financial_year = models.CharField(max_length=12, db_index=True)
    sales_order = models.OneToOneField(SalesOrder, on_delete=models.PROTECT, related_name="tax_invoice")
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="tax_invoices")
    invoice_date = models.DateField(db_index=True)
    supply_type = models.CharField(max_length=20, choices=SupplyType.choices)
    place_of_supply = models.CharField(max_length=100)
    taxable_amount = models.DecimalField(max_digits=14, decimal_places=2)
    cgst_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    sgst_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    igst_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    total_gst = models.DecimalField(max_digits=14, decimal_places=2)
    grand_total = models.DecimalField(max_digits=14, decimal_places=2)
    paid_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    outstanding_amount = models.DecimalField(max_digits=14, decimal_places=2)
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.POSTED, db_index=True)
    cancellation_reason = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, related_name="created_invoices"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "invoicing_tax_invoice"
        ordering = ["-invoice_date", "-id"]

    def __str__(self):
        return f"{self.invoice_number} | {self.customer.name} | ₹{self.grand_total}"


class CreditNote(models.Model):
    credit_note_number = models.CharField(max_length=40, unique=True)
    invoice = models.ForeignKey(TaxInvoice, on_delete=models.PROTECT, related_name="credit_notes")
    issue_date = models.DateField()
    reason = models.TextField()
    taxable_amount = models.DecimalField(max_digits=14, decimal_places=2)
    cgst_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    sgst_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    igst_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    total_amount = models.DecimalField(max_digits=14, decimal_places=2)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, related_name="created_credit_notes"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "invoicing_credit_note"
        ordering = ["-issue_date", "-id"]

    def __str__(self):
        return f"{self.credit_note_number} -> {self.invoice.invoice_number}"
