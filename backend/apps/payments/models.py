from django.conf import settings
from django.db import models
from apps.customers.models import Customer
from apps.invoicing.models import TaxInvoice


class PaymentReceipt(models.Model):
    class Mode(models.TextChoices):
        NEFT = "NEFT", "NEFT / Bank Transfer"
        RTGS = "RTGS", "RTGS"
        UPI = "UPI", "UPI"
        CASH = "CASH", "Cash"
        CHEQUE = "CHEQUE", "Cheque"

    receipt_number = models.CharField(max_length=40, unique=True)
    invoice = models.ForeignKey(TaxInvoice, on_delete=models.PROTECT, related_name="payments")
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="payments")
    payment_date = models.DateField(db_index=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    payment_mode = models.CharField(max_length=20, choices=Mode.choices, default=Mode.NEFT)
    reference_no = models.CharField(max_length=80, blank=True, default="")
    notes = models.TextField(blank=True, default="")
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, related_name="recorded_payments"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "payments_receipt"
        ordering = ["-payment_date", "-id"]

    def __str__(self):
        return f"{self.receipt_number} | {self.customer.name} | ₹{self.amount}"
