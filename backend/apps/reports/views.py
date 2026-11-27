from django.http import HttpResponse
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdminOrOwner, IsAdminOrSupervisorOrOwner
from .exports import export_csv, export_pdf, export_xlsx
from .services import build_report


class ReportView(APIView):
    def get_permissions(self):
        report_key = self.kwargs.get("report_key", "")
        if report_key in (
            "raw-material-stock",
            "finished-goods-stock",
            "stock-ledger",
            "production-variance",
            "production-consumption",
        ):
            return [IsAdminOrSupervisorOrOwner()]
        return [IsAdminOrOwner()]

    def get(self, request, report_key: str):
        start_date = request.query_params.get("start_date")
        end_date = request.query_params.get("end_date")
        export_fmt = request.query_params.get("export", "").lower()

        try:
            report = build_report(report_key, start_date=start_date, end_date=end_date)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_404_NOT_FOUND)

        if export_fmt == "csv":
            data = export_csv(report["title"], report["columns"], report["rows"])
            resp = HttpResponse(data, content_type="text/csv")
            resp["Content-Disposition"] = f'attachment; filename="{report_key}.csv"'
            return resp

        if export_fmt == "xlsx":
            data = export_xlsx(report["title"], report["columns"], report["rows"])
            resp = HttpResponse(
                data,
                content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
            resp["Content-Disposition"] = f'attachment; filename="{report_key}.xlsx"'
            return resp

        if export_fmt == "pdf":
            subtitle = f"Period: {start_date or 'All'} to {end_date or 'Present'}"
            data = export_pdf(report["title"], report["columns"], report["rows"], subtitle=subtitle)
            resp = HttpResponse(data, content_type="application/pdf")
            resp["Content-Disposition"] = f'attachment; filename="{report_key}.pdf"'
            return resp

        return Response(report)
