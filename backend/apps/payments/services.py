from datetime import date
from decimal import Decimal
from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.audit.services import record_audit_log
from apps.inventory.services import q2
from apps.invoicing.models import TaxInvoice
from apps.invoicing.services import get_financial_year
from .models import PaymentReceipt


@transaction.atomic
def record_payment(
    *,
    invoice_id: int,
    payment_date: date,
    amount: Decimal,
    payment_mode: str = PaymentReceipt.Mode.NEFT,
    reference_no: str = "",
    notes: str = "",
    user=None,
) -> PaymentReceipt:
    invoice = TaxInvoice.objects.select_for_update().select_related("customer").get(pk=invoice_id)
    if invoice.status == TaxInvoice.Status.CANCELLED:
        raise ValidationError(f"Cannot record payment against cancelled invoice {invoice.invoice_number}.")
    if invoice.status == TaxInvoice.Status.PAID or invoice.outstanding_amount <= Decimal("0.00"):
        raise ValidationError(f"Invoice {invoice.invoice_number} is already fully paid.")

    pay_amt = q2(Decimal(amount))
    if pay_amt <= Decimal("0.00"):
        raise ValidationError("Payment amount must be greater than zero.")
    if pay_amt > invoice.outstanding_amount:
        raise ValidationError(
            f"Payment amount ₹{pay_amt} exceeds outstanding balance ₹{invoice.outstanding_amount} on {invoice.invoice_number}."
        )

    fy = get_financial_year(payment_date)
    seq = PaymentReceipt.objects.count() + 1
    receipt_number = f"RCPT/{fy}/{seq:04d}"
    while PaymentReceipt.objects.filter(receipt_number=receipt_number).exists():
        seq += 1
        receipt_number = f"RCPT/{fy}/{seq:04d}"

    receipt = PaymentReceipt.objects.create(
        receipt_number=receipt_number,
        invoice=invoice,
        customer=invoice.customer,
        payment_date=payment_date,
        amount=pay_amt,
        payment_mode=payment_mode,
        reference_no=reference_no,
        notes=notes,
        recorded_by=user if getattr(user, "is_authenticated", False) else None,
    )

    old_paid = invoice.paid_amount
    old_outstanding = invoice.outstanding_amount
    invoice.paid_amount = q2(invoice.paid_amount + pay_amt)
    invoice.outstanding_amount = q2(invoice.grand_total - invoice.paid_amount)
    invoice.status = (
        TaxInvoice.Status.PAID
        if invoice.outstanding_amount <= Decimal("0.00")
        else TaxInvoice.Status.PARTIALLY_PAID
    )
    invoice.save(update_fields=["paid_amount", "outstanding_amount", "status"])

    record_audit_log(
        user=user,
        action="PAYMENT_RECORDED",
        entity_type="PaymentReceipt",
        entity_id=receipt.id,
        entity_ref=receipt.receipt_number,
        old_values={"paid_amount": old_paid, "outstanding_amount": old_outstanding},
        new_values={
            "invoice": invoice.invoice_number,
            "payment_amount": pay_amt,
            "paid_amount": invoice.paid_amount,
            "outstanding_amount": invoice.outstanding_amount,
            "invoice_status": invoice.status,
        },
    )
    return receipt


def get_customer_receivables_and_ageing(as_of_date: date | None = None) -> list[dict]:
    ref_date = as_of_date or date.today()
    invoices = (
        TaxInvoice.objects.filter(outstanding_amount__gt=Decimal("0.00"))
        .exclude(status=TaxInvoice.Status.CANCELLED)
        .select_related("customer")
    )

    by_customer: dict[int, dict] = {}
    for inv in invoices:
        days = max(0, (ref_date - inv.invoice_date).days)
        cid = inv.customer_id
        if cid not in by_customer:
            by_customer[cid] = {
                "customer_id": cid,
                "customer_code": inv.customer.code,
                "customer_name": inv.customer.name,
                "customer_type": inv.customer.customer_type,
                "state": inv.customer.state,
                "invoice_count": 0,
                "total_invoiced": Decimal("0.00"),
                "total_paid": Decimal("0.00"),
                "total_outstanding": Decimal("0.00"),
                "bucket_0_30": Decimal("0.00"),
                "bucket_31_60": Decimal("0.00"),
                "bucket_61_90": Decimal("0.00"),
                "bucket_90_plus": Decimal("0.00"),
            }
        entry = by_customer[cid]
        entry["invoice_count"] += 1
        entry["total_invoiced"] += inv.grand_total
        entry["total_paid"] += inv.paid_amount
        entry["total_outstanding"] += inv.outstanding_amount
        if days <= 30:
            entry["bucket_0_30"] += inv.outstanding_amount
        elif days <= 60:
            entry["bucket_31_60"] += inv.outstanding_amount
        elif days <= 90:
            entry["bucket_61_90"] += inv.outstanding_amount
        else:
            entry["bucket_90_plus"] += inv.outstanding_amount

    results = []
    for entry in by_customer.values():
        results.append(
            {
                **entry,
                "total_invoiced": str(q2(entry["total_invoiced"])),
                "total_paid": str(q2(entry["total_paid"])),
                "total_outstanding": str(q2(entry["total_outstanding"])),
                "bucket_0_30": str(q2(entry["bucket_0_30"])),
                "bucket_31_60": str(q2(entry["bucket_31_60"])),
                "bucket_61_90": str(q2(entry["bucket_61_90"])),
                "bucket_90_plus": str(q2(entry["bucket_90_plus"])),
            }
        )
    return results
