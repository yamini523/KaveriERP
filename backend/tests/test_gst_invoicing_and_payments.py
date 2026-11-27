from datetime import date
from decimal import Decimal
from django.test import TestCase
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from apps.audit.management.commands.seed_benchmark import seed_benchmark_master_data
from apps.inventory.models import StockLedger
from apps.inventory.services import apply_stock_movement
from apps.invoicing.models import TaxInvoice
from apps.invoicing.services import cancel_invoice_with_credit_note, generate_invoice_from_order
from apps.payments.services import record_payment
from apps.sales.services import approve_sales_order, create_sales_order


class GSTInvoicingAndPaymentsTests(TestCase):
    def setUp(self):
        self.ctx = seed_benchmark_master_data(default_password="TestPassword123")
        # Add extra FG stock so both TN and KA orders can be invoiced
        apply_stock_movement(
            product=self.ctx["products"]["FG-MURUKKU-200G"],
            movement_type=StockLedger.MovementType.OPENING,
            quantity_delta=Decimal("300.000"),
            unit_cost=Decimal("30.0000"),
            reference_type="TestSeed",
            reference_id=1,
            reference_number="TEST-FG-TOPUP",
            user=self.ctx["users"]["admin"],
        )

    def test_intra_state_cgst_sgst_vs_inter_state_igst(self):
        fg = self.ctx["products"]["FG-MURUKKU-200G"]
        order_tn = create_sales_order(
            customer=self.ctx["retailer_a"],
            salesman=self.ctx["users"]["salesman_a"],
            order_date=date.today(),
            items_data=[{"product": fg, "quantity": Decimal("100.000")}],
        )
        approve_sales_order(order_id=order_tn.id, user=self.ctx["users"]["admin"])
        inv_tn = generate_invoice_from_order(order_id=order_tn.id, user=self.ctx["users"]["admin"])
        self.assertEqual(inv_tn.supply_type, TaxInvoice.SupplyType.INTRA_STATE)
        self.assertEqual(inv_tn.cgst_amount, Decimal("125.00"))
        self.assertEqual(inv_tn.sgst_amount, Decimal("125.00"))
        self.assertEqual(inv_tn.igst_amount, Decimal("0.00"))

        order_ka = create_sales_order(
            customer=self.ctx["distributor_b"],
            salesman=self.ctx["users"]["salesman_b"],
            order_date=date.today(),
            items_data=[{"product": fg, "quantity": Decimal("100.000")}],
        )
        approve_sales_order(order_id=order_ka.id, user=self.ctx["users"]["admin"])
        inv_ka = generate_invoice_from_order(order_id=order_ka.id, user=self.ctx["users"]["admin"])
        self.assertEqual(inv_ka.supply_type, TaxInvoice.SupplyType.INTER_STATE)
        self.assertEqual(inv_ka.cgst_amount, Decimal("0.00"))
        self.assertEqual(inv_ka.sgst_amount, Decimal("0.00"))
        self.assertEqual(inv_ka.igst_amount, Decimal("250.00"))

    def test_posted_invoice_cannot_be_deleted_and_uses_credit_note(self):
        fg = self.ctx["products"]["FG-MURUKKU-200G"]
        order = create_sales_order(
            customer=self.ctx["retailer_a"],
            salesman=self.ctx["users"]["salesman_a"],
            order_date=date.today(),
            items_data=[{"product": fg, "quantity": Decimal("20.000")}],
        )
        approve_sales_order(order_id=order.id, user=self.ctx["users"]["admin"])
        inv = generate_invoice_from_order(order_id=order.id, user=self.ctx["users"]["admin"])

        client = APIClient()
        client.force_authenticate(user=self.ctx["users"]["admin"])
        del_resp = client.delete(f"/api/v1/invoicing/invoices/{inv.id}/")
        self.assertEqual(del_resp.status_code, 405)

        cn = cancel_invoice_with_credit_note(
            invoice_id=inv.id, reason="Customer cancelled order", user=self.ctx["users"]["admin"]
        )
        inv.refresh_from_db()
        self.assertEqual(inv.status, TaxInvoice.Status.CANCELLED)
        self.assertEqual(cn.total_amount, inv.grand_total)

    def test_partial_payment_and_overpayment_guard(self):
        fg = self.ctx["products"]["FG-MURUKKU-200G"]
        order = create_sales_order(
            customer=self.ctx["retailer_a"],
            salesman=self.ctx["users"]["salesman_a"],
            order_date=date.today(),
            items_data=[{"product": fg, "quantity": Decimal("20.000")}],
        )
        approve_sales_order(order_id=order.id, user=self.ctx["users"]["admin"])
        inv = generate_invoice_from_order(order_id=order.id, user=self.ctx["users"]["admin"])  # Total 1050.00

        record_payment(
            invoice_id=inv.id,
            payment_date=date.today(),
            amount=Decimal("500.00"),
            user=self.ctx["users"]["admin"],
        )
        inv.refresh_from_db()
        self.assertEqual(inv.outstanding_amount, Decimal("550.00"))
        self.assertEqual(inv.status, TaxInvoice.Status.PARTIALLY_PAID)

        with self.assertRaises(ValidationError):
            record_payment(
                invoice_id=inv.id,
                payment_date=date.today(),
                amount=Decimal("600.00"),
                user=self.ctx["users"]["admin"],
            )
