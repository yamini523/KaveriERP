import csv
import io
from xml.sax.saxutils import escape
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def export_csv(title: str, columns: list[str], rows: list[list]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(columns)
    for r in rows:
        writer.writerow([str(c) for c in r])
    return buf.getvalue().encode("utf-8")


def export_xlsx(title: str, columns: list[str], rows: list[list]) -> bytes:
    wb = Workbook()
    ws = wb.active
    safe_sheet_title = "".join("_" if ch in '[]:*?/\\' else ch for ch in title)[:31] or "Report"
    ws.title = safe_sheet_title

    ws.append([title])
    ws["A1"].font = Font(bold=True, size=13)
    ws.append([])
    ws.append(columns)

    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF")
    for cell in ws[3]:
        cell.fill = header_fill
        cell.font = header_font

    for r in rows:
        ws.append([str(c) for c in r])

    for col in ws.columns:
        max_len = max((len(str(c.value or "")) for c in col), default=10)
        ws.column_dimensions[col[0].column_letter].width = min(max_len + 4, 38)

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def export_pdf(title: str, columns: list[str], rows: list[list], subtitle: str = "") -> bytes:
    out = io.BytesIO()
    doc = SimpleDocTemplate(
        out,
        pagesize=landscape(A4),
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
    )
    styles = getSampleStyleSheet()
    elements = [Paragraph(f"<b>Kaveri Traditional Foods — {escape(title)}</b>", styles["Title"])]
    if subtitle:
        elements.append(Paragraph(escape(subtitle), styles["Normal"]))
    elements.append(Spacer(1, 5 * mm))

    table_data = [columns] + [[str(c) for c in r] for r in rows]
    if len(table_data) == 1:
        table_data.append(["No records found"] + [""] * (len(columns) - 1))

    t = Table(table_data, repeatRows=1)
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("BOX", (0, 0), (-1, -1), 0.5, colors.grey),
                ("INNERGRID", (0, 0), (-1, -1), 0.25, colors.lightgrey),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    elements.append(t)
    doc.build(elements)
    return out.getvalue()
