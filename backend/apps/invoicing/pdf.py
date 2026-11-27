import io
from xml.sax.saxutils import escape
from django.conf import settings
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet

from .models import TaxInvoice


def render_tax_invoice_pdf(invoice: TaxInvoice) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=15 * mm,
        leftMargin=15 * mm,
        topMargin=15 * mm,
        bottomMargin=15 * mm,
    )
    styles = getSampleStyleSheet()
    elements = []

    company_name = getattr(settings, "COMPANY_NAME", "Kaveri Traditional Foods Pvt. Ltd.")
    company_gstin = getattr(settings, "COMPANY_GSTIN", "33AABCK4821M1Z5")
    company_addr = getattr(settings, "COMPANY_ADDRESS", "Thanjavur, Tamil Nadu")

    elements.append(Paragraph(f"<b>{escape(company_name)}</b>", styles["Title"]))
    elements.append(Paragraph(f"{escape(company_addr)} | GSTIN: <b>{escape(company_gstin)}</b>", styles["Normal"]))
    elements.append(Spacer(1, 6 * mm))

    elements.append(Paragraph("<b>TAX INVOICE</b>", styles["Heading2"]))
    meta_data = [
        ["Invoice No:", invoice.invoice_number, "Invoice Date:", str(invoice.invoice_date)],
        ["Financial Year:", invoice.financial_year, "Order Ref:", invoice.sales_order.order_number],
        ["Bill To:", invoice.customer.name, "Supply Type:", invoice.get_supply_type_display()],
        ["Customer GSTIN:", invoice.customer.gstin or "Unregistered", "Place of Supply:", invoice.place_of_supply],
    ]
    meta_table = Table(meta_data, colWidths=[32 * mm, 60 * mm, 34 * mm, 54 * mm])
    meta_table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("BOX", (0, 0), (-1, -1), 0.5, colors.grey),
                ("INNERGRID", (0, 0), (-1, -1), 0.25, colors.lightgrey),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(meta_table)
    elements.append(Spacer(1, 6 * mm))

    item_rows = [["#", "Item Description", "HSN", "Qty", "UOM", "Rate (INR)", "Taxable (INR)", "GST %", "Total (INR)"]]
    for idx, item in enumerate(invoice.sales_order.items.select_related("product", "product__gst_slab", "uom").all(), start=1):
        hsn = item.product.gst_slab.hsn_code if item.product.gst_slab else "-"
        item_rows.append(
            [
                str(idx),
                item.product.name,
                hsn,
                f"{item.quantity:.2f}",
                item.uom.code,
                f"{item.unit_price:.2f}",
                f"{item.taxable_amount:.2f}",
                f"{item.gst_rate_pct:.2f}%",
                f"{item.line_total:.2f}",
            ]
        )

    items_table = Table(item_rows, colWidths=[8 * mm, 48 * mm, 18 * mm, 16 * mm, 14 * mm, 20 * mm, 22 * mm, 14 * mm, 20 * mm])
    items_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("ALIGN", (3, 1), (-1, -1), "RIGHT"),
                ("BOX", (0, 0), (-1, -1), 0.5, colors.grey),
                ("INNERGRID", (0, 0), (-1, -1), 0.25, colors.lightgrey),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(items_table)
    elements.append(Spacer(1, 6 * mm))

    summary_rows = [
        ["Taxable Value", f"INR {invoice.taxable_amount:.2f}"],
        ["CGST", f"INR {invoice.cgst_amount:.2f}"],
        ["SGST", f"INR {invoice.sgst_amount:.2f}"],
        ["IGST", f"INR {invoice.igst_amount:.2f}"],
        ["Invoice Grand Total", f"INR {invoice.grand_total:.2f}"],
        ["Paid Amount", f"INR {invoice.paid_amount:.2f}"],
        ["Outstanding Balance", f"INR {invoice.outstanding_amount:.2f}"],
    ]
    summary_table = Table(summary_rows, colWidths=[55 * mm, 40 * mm], hAlign="RIGHT")
    summary_table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
                ("FONTNAME", (0, 4), (-1, 4), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                ("BOX", (0, 0), (-1, -1), 0.5, colors.grey),
                ("INNERGRID", (0, 0), (-1, -1), 0.25, colors.lightgrey),
                ("BACKGROUND", (0, 4), (-1, 4), colors.HexColor("#f1f5f9")),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(summary_table)
    elements.append(Spacer(1, 10 * mm))
    elements.append(Paragraph(f"For {escape(company_name)} — Authorized Signatory", styles["Normal"]))

    doc.build(elements)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
