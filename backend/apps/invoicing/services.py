from datetime import date
from decimal import Decimal
from django.conf import settings
from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.audit.services import record_audit_log
from apps.inventory.services import q2
from apps.sales.models import SalesOrder
from .models import CreditNote, TaxInvoice


def get_financial_year(ref_date: date) -> str:
    """Indian GST Financial Year (April 1 to March 31), e.g., 2026-27."""
    start_year = ref_date.year if ref_date.month >= 4 else ref_date.year - 1
    end_short = str(start_year + 1)[-2:]
    return f"{start_year}-{end_short}"


@transaction.atomic
def generate_invoice_from_order(*, order_id: int, invoice_date: date | None = None, user=None) -> TaxInvoice:
    order = SalesOrder.objects.select_for_update().select_related("customer").get(pk=order_id)
    if hasattr(order, "tax_invoice"):
        raise ValidationError(f"Order {order.order_number} already has invoice {order.tax_invoice.invoice_number}.")
    if order.status != SalesOrder.Status.APPROVED:
        raise ValidationError(f"Only APPROVED orders can be invoiced. Current status: {order.status}.")

    inv_date = invoice_date or order.order_date or date.today()
    fy = get_financial_year(inv_date)
    seq = TaxInvoice.objects.filter(financial_year=fy).count() + 1
    invoice_number = f"INV/{fy}/{seq:04d}"
    while TaxInvoice.objects.filter(invoice_number=invoice_number).exists():
        seq += 1
        invoice_number = f"INV/{fy}/{seq:04d}"

    factory_state = getattr(settings, "FACTORY_STATE", "Tamil Nadu").strip().lower()
    customer_state = order.customer.state.strip().lower()

    taxable_amount = q2(order.subtotal)
    total_gst = q2(order.gst_total)

    if customer_state == factory_state:
        supply_type = TaxInvoice.SupplyType.INTRA_STATE
        cgst = q2(total_gst / Decimal("2"))
        sgst = q2(total_gst - cgst)
        igst = Decimal("0.00")
    else:
        supply_type = TaxInvoice.SupplyType.INTER_STATE
        cgst = Decimal("0.00")
        sgst = Decimal("0.00")
        igst = total_gst

    grand_total = q2(taxable_amount + cgst + sgst + igst)

    invoice = TaxInvoice.objects.create(
        invoice_number=invoice_number,
        financial_year=fy,
        sales_order=order,
        customer=order.customer,
        invoice_date=inv_date,
        supply_type=supply_type,
        place_of_supply=order.customer.state,
        taxable_amount=taxable_amount,
        cgst_amount=cgst,
        sgst_amount=sgst,
        igst_amount=igst,
        total_gst=q2(cgst + sgst + igst),
        grand_total=grand_total,
        paid_amount=Decimal("0.00"),
        outstanding_amount=grand_total,
        status=TaxInvoice.Status.POSTED,
        created_by=user if getattr(user, "is_authenticated", False) else None,
    )

    order.status = SalesOrder.Status.INVOICED
    order.save(update_fields=["status"])

    record_audit_log(
        user=user,
        action="TAX_INVOICE_POSTED",
        entity_type="TaxInvoice",
        entity_id=invoice.id,
        entity_ref=invoice.invoice_number,
        new_values={
            "sales_order": order.order_number,
            "supply_type": supply_type,
            "taxable_amount": taxable_amount,
            "cgst": cgst,
            "sgst": sgst,
            "igst": igst,
            "grand_total": grand_total,
        },
    )
    return invoice


@transaction.atomic
def cancel_invoice_with_credit_note(*, invoice_id: int, reason: str, issue_date: date | None = None, user=None) -> CreditNote:
    invoice = TaxInvoice.objects.select_for_update().get(pk=invoice_id)
    if invoice.status == TaxInvoice.Status.CANCELLED:
        raise ValidationError(f"Invoice {invoice.invoice_number} is already cancelled.")
    if invoice.paid_amount > Decimal("0.00"):
        raise ValidationError(
            f"Invoice {invoice.invoice_number} has ₹{invoice.paid_amount} in recorded payments and cannot be cancelled directly."
        )

    cn_date = issue_date or date.today()
    fy = get_financial_year(cn_date)
    seq = CreditNote.objects.count() + 1
    cn_number = f"CN/{fy}/{seq:04d}"
    while CreditNote.objects.filter(credit_note_number=cn_number).exists():
        seq += 1
        cn_number = f"CN/{fy}/{seq:04d}"

    credit_note = CreditNote.objects.create(
        credit_note_number=cn_number,
        invoice=invoice,
        issue_date=cn_date,
        reason=reason,
        taxable_amount=invoice.taxable_amount,
        cgst_amount=invoice.cgst_amount,
        sgst_amount=invoice.sgst_amount,
        igst_amount=invoice.igst_amount,
        total_amount=invoice.grand_total,
        created_by=user if getattr(user, "is_authenticated", False) else None,
    )

    old_status = invoice.status
    invoice.status = TaxInvoice.Status.CANCELLED
    invoice.outstanding_amount = Decimal("0.00")
    invoice.cancellation_reason = reason
    invoice.save(update_fields=["status", "outstanding_amount", "cancellation_reason"])

    record_audit_log(
        user=user,
        action="TAX_INVOICE_CANCELLED_CREDIT_NOTE",
        entity_type="TaxInvoice",
        entity_id=invoice.id,
        entity_ref=invoice.invoice_number,
        old_values={"status": old_status},
        new_values={"status": invoice.status, "credit_note_number": cn_number, "reason": reason},
    )
    return credit_note
