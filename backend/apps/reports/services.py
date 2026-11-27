from datetime import date
from decimal import Decimal
from django.db.models import F, Sum
from apps.costing.models import ProductionCostSheet
from apps.inventory.models import StockBalance, StockLedger
from apps.inventory.services import q2, q3
from apps.invoicing.models import TaxInvoice
from apps.payments.models import PaymentReceipt
from apps.production.models import ProductionRun
from apps.products.models import Product
from apps.purchases.models import PurchaseOrder
from apps.sales.models import SalesOrderItem


def _parse_dates(start_date: str | None, end_date: str | None):
    sd = date.fromisoformat(start_date) if start_date else None
    ed = date.fromisoformat(end_date) if end_date else None
    return sd, ed


def build_report(report_key: str, start_date: str | None = None, end_date: str | None = None) -> dict:
    sd, ed = _parse_dates(start_date, end_date)

    if report_key == "sales-register":
        qs = TaxInvoice.objects.select_related("customer", "sales_order").exclude(status=TaxInvoice.Status.CANCELLED)
        if sd:
            qs = qs.filter(invoice_date__gte=sd)
        if ed:
            qs = qs.filter(invoice_date__lte=ed)
        columns = [
            "Invoice No",
            "Date",
            "Customer",
            "Supply Type",
            "Taxable (INR)",
            "CGST",
            "SGST",
            "IGST",
            "Total (INR)",
            "Paid (INR)",
            "Outstanding (INR)",
            "Status",
        ]
        rows = [
            [
                inv.invoice_number,
                str(inv.invoice_date),
                inv.customer.name,
                inv.supply_type,
                str(inv.taxable_amount),
                str(inv.cgst_amount),
                str(inv.sgst_amount),
                str(inv.igst_amount),
                str(inv.grand_total),
                str(inv.paid_amount),
                str(inv.outstanding_amount),
                inv.status,
            ]
            for inv in qs
        ]
        return {"title": "Sales Register", "columns": columns, "rows": rows}

    if report_key == "customer-sales":
        qs = TaxInvoice.objects.select_related("customer").exclude(status=TaxInvoice.Status.CANCELLED)
        if sd:
            qs = qs.filter(invoice_date__gte=sd)
        if ed:
            qs = qs.filter(invoice_date__lte=ed)
        agg = (
            qs.values("customer__code", "customer__name", "customer__state", "customer__customer_type")
            .annotate(
                taxable=Sum("taxable_amount"),
                gst=Sum("total_gst"),
                grand=Sum("grand_total"),
                paid=Sum("paid_amount"),
                outstanding=Sum("outstanding_amount"),
            )
            .order_by("-grand")
        )
        columns = ["Code", "Customer", "Type", "State", "Taxable (INR)", "GST (INR)", "Total Sales (INR)", "Paid (INR)", "Outstanding (INR)"]
        rows = [
            [
                r["customer__code"],
                r["customer__name"],
                r["customer__customer_type"],
                r["customer__state"],
                str(q2(r["taxable"] or 0)),
                str(q2(r["gst"] or 0)),
                str(q2(r["grand"] or 0)),
                str(q2(r["paid"] or 0)),
                str(q2(r["outstanding"] or 0)),
            ]
            for r in agg
        ]
        return {"title": "Customer-wise Sales Summary", "columns": columns, "rows": rows}

    if report_key == "product-sales":
        qs = SalesOrderItem.objects.select_related("product", "uom", "sales_order").filter(
            sales_order__tax_invoice__isnull=False
        ).exclude(sales_order__tax_invoice__status=TaxInvoice.Status.CANCELLED)
        if sd:
            qs = qs.filter(sales_order__tax_invoice__invoice_date__gte=sd)
        if ed:
            qs = qs.filter(sales_order__tax_invoice__invoice_date__lte=ed)
        agg = (
            qs.values("product__sku", "product__name", "uom__code")
            .annotate(qty=Sum("quantity"), taxable=Sum("taxable_amount"), gst=Sum("gst_amount"), total=Sum("line_total"))
            .order_by("-total")
        )
        columns = ["SKU", "Product", "UOM", "Qty Sold", "Taxable (INR)", "GST (INR)", "Total (INR)"]
        rows = [
            [
                r["product__sku"],
                r["product__name"],
                r["uom__code"],
                str(q3(r["qty"] or 0)),
                str(q2(r["taxable"] or 0)),
                str(q2(r["gst"] or 0)),
                str(q2(r["total"] or 0)),
            ]
            for r in agg
        ]
        return {"title": "Product-wise Sales Summary", "columns": columns, "rows": rows}

    if report_key == "gst-summary":
        qs = TaxInvoice.objects.exclude(status=TaxInvoice.Status.CANCELLED)
        if sd:
            qs = qs.filter(invoice_date__gte=sd)
        if ed:
            qs = qs.filter(invoice_date__lte=ed)
        agg = qs.values("supply_type").annotate(
            taxable=Sum("taxable_amount"),
            cgst=Sum("cgst_amount"),
            sgst=Sum("sgst_amount"),
            igst=Sum("igst_amount"),
            total_gst=Sum("total_gst"),
            grand=Sum("grand_total"),
        )
        columns = ["Supply Type", "Taxable Value (INR)", "CGST (INR)", "SGST (INR)", "IGST (INR)", "Total GST (INR)", "Invoice Total (INR)"]
        rows = [
            [
                r["supply_type"],
                str(q2(r["taxable"] or 0)),
                str(q2(r["cgst"] or 0)),
                str(q2(r["sgst"] or 0)),
                str(q2(r["igst"] or 0)),
                str(q2(r["total_gst"] or 0)),
                str(q2(r["grand"] or 0)),
            ]
            for r in agg
        ]
        return {"title": "GST Summary Report", "columns": columns, "rows": rows}

    if report_key == "purchase-register":
        qs = PurchaseOrder.objects.select_related("supplier").all()
        if sd:
            qs = qs.filter(order_date__gte=sd)
        if ed:
            qs = qs.filter(order_date__lte=ed)
        columns = ["PO Number", "Order Date", "Supplier", "State", "Status", "Total Amount (INR)", "Received At"]
        rows = [
            [
                po.po_number,
                str(po.order_date),
                po.supplier.name,
                po.supplier.state,
                po.status,
                str(po.total_amount),
                po.received_at.strftime("%Y-%m-%d %H:%M") if po.received_at else "-",
            ]
            for po in qs
        ]
        return {"title": "Purchase Register", "columns": columns, "rows": rows}

    if report_key == "raw-material-stock":
        qs = StockBalance.objects.select_related("product", "product__uom").filter(
            product__item_type__in=[Product.ItemType.RAW_MATERIAL, Product.ItemType.PACKAGING]
        )
        columns = ["SKU", "Material", "Category", "UOM", "Qty On Hand", "Weighted Avg Cost (INR)", "Stock Value (INR)"]
        rows = [
            [
                b.product.sku,
                b.product.name,
                b.product.get_item_type_display(),
                b.product.uom.code,
                str(b.quantity_on_hand),
                str(b.weighted_avg_cost),
                str(b.total_value),
            ]
            for b in qs
        ]
        return {"title": "Raw Material & Packaging Stock Summary", "columns": columns, "rows": rows}

    if report_key == "finished-goods-stock":
        qs = StockBalance.objects.select_related("product", "product__uom").filter(
            product__item_type=Product.ItemType.FINISHED_GOOD
        )
        columns = ["SKU", "Product", "Pack Size", "UOM", "Qty On Hand", "Weighted Avg Cost (INR)", "Selling Price (INR)", "Stock Value (INR)"]
        rows = [
            [
                b.product.sku,
                b.product.name,
                b.product.pack_size,
                b.product.uom.code,
                str(b.quantity_on_hand),
                str(b.weighted_avg_cost),
                str(b.product.selling_price),
                str(b.total_value),
            ]
            for b in qs
        ]
        return {"title": "Finished Goods Stock Summary", "columns": columns, "rows": rows}

    if report_key == "stock-ledger":
        qs = StockLedger.objects.select_related("product", "product__uom").all()
        if sd:
            qs = qs.filter(created_at__date__gte=sd)
        if ed:
            qs = qs.filter(created_at__date__lte=ed)
        columns = ["Timestamp", "Product", "Movement Type", "Delta", "UOM", "Unit Cost", "Total Cost", "Balance After", "Reference"]
        rows = [
            [
                e.created_at.strftime("%Y-%m-%d %H:%M"),
                e.product.name,
                e.movement_type,
                str(e.quantity_delta),
                e.product.uom.code,
                str(e.unit_cost),
                str(e.total_cost),
                str(e.balance_after),
                e.reference_number,
            ]
            for e in qs[:500]
        ]
        return {"title": "Immutable Stock Movement Ledger", "columns": columns, "rows": rows}

    if report_key == "production-variance":
        qs = ProductionRun.objects.select_related("finished_product", "bom").filter(status=ProductionRun.Status.POSTED)
        if sd:
            qs = qs.filter(run_date__gte=sd)
        if ed:
            qs = qs.filter(run_date__lte=ed)
        columns = ["Run No", "Date", "Product", "BOM", "Expected", "Good Output", "Damaged Pkg", "Cartons", "Yield Var %", "Wastage %", "Flagged"]
        rows = [
            [
                r.run_number,
                str(r.run_date),
                r.finished_product.name,
                r.bom.version_label,
                str(r.expected_output_qty),
                str(r.actual_good_output),
                str(r.damaged_packaging_qty),
                str(r.cartons_used),
                f"{r.yield_variance_pct}%",
                f"{r.wastage_pct}%",
                "FLAGGED (>3%)" if r.is_variance_flagged else "OK",
            ]
            for r in qs
        ]
        return {"title": "Production & Variance Report", "columns": columns, "rows": rows}

    if report_key == "production-consumption":
        from apps.production.models import MaterialConsumption

        qs = MaterialConsumption.objects.select_related(
            "production_run", "production_run__finished_product", "material", "uom"
        ).filter(production_run__status=ProductionRun.Status.POSTED)
        if sd:
            qs = qs.filter(production_run__run_date__gte=sd)
        if ed:
            qs = qs.filter(production_run__run_date__lte=ed)
        columns = [
            "Run No",
            "Date",
            "Finished Product",
            "Material",
            "Role",
            "Planned Qty",
            "Actual Qty",
            "UOM",
            "Variance Qty",
            "Variance %",
            "Status",
            "Total Cost (INR)",
        ]
        rows = [
            [
                c.production_run.run_number,
                str(c.production_run.run_date),
                c.production_run.finished_product.name,
                c.material.name,
                c.material_role,
                str(c.planned_qty),
                str(c.actual_qty),
                c.uom.code,
                str(c.variance_qty),
                f"{c.variance_pct}%",
                "FLAGGED (>3%)" if c.is_variance_flagged else "OK",
                str(c.total_cost),
            ]
            for c in qs
        ]
        return {"title": "Production Planned vs Actual Material Consumption", "columns": columns, "rows": rows}

    if report_key == "cost-per-packet":
        qs = ProductionCostSheet.objects.select_related("production_run", "production_run__finished_product").all()
        if sd:
            qs = qs.filter(production_run__run_date__gte=sd)
        if ed:
            qs = qs.filter(production_run__run_date__lte=ed)
        columns = [
            "Run No",
            "Product",
            "RM Cost (INR)",
            "Packaging Cost (INR)",
            "Labour (INR)",
            "Gas/Power (INR)",
            "Total Cost (INR)",
            "Good Packets",
            "Cost/Packet (INR)",
            "Selling Price (INR)",
            "Gross Margin %",
        ]
        rows = [
            [
                c.production_run.run_number,
                c.production_run.finished_product.name,
                str(c.raw_material_cost),
                str(c.packaging_cost),
                str(c.labour_cost),
                str(c.utility_cost),
                str(c.total_production_cost),
                str(c.good_output_qty),
                str(c.cost_per_good_packet),
                str(c.selling_price_per_packet),
                f"{c.estimated_gross_margin_pct}%",
            ]
            for c in qs
        ]
        return {"title": "Cost-Per-Packet & Margin Report", "columns": columns, "rows": rows}

    if report_key == "collections-outstanding":
        qs = TaxInvoice.objects.select_related("customer").exclude(status=TaxInvoice.Status.CANCELLED)
        if sd:
            qs = qs.filter(invoice_date__gte=sd)
        if ed:
            qs = qs.filter(invoice_date__lte=ed)
        columns = ["Invoice No", "Date", "Customer", "Grand Total (INR)", "Collected (INR)", "Outstanding (INR)", "Status"]
        rows = [
            [
                inv.invoice_number,
                str(inv.invoice_date),
                inv.customer.name,
                str(inv.grand_total),
                str(inv.paid_amount),
                str(inv.outstanding_amount),
                inv.status,
            ]
            for inv in qs
        ]
        return {"title": "Collections & Outstanding Receivables Report", "columns": columns, "rows": rows}

    raise ValueError(f"Unknown report key: {report_key}")
