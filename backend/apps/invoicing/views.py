from django.http import HttpResponse
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import User
from apps.accounts.permissions import IsAdminRole
from .models import CreditNote, TaxInvoice
from .pdf import render_tax_invoice_pdf
from .serializers import (
    CancelInvoiceInputSerializer,
    CreditNoteSerializer,
    GenerateInvoiceInputSerializer,
    TaxInvoiceSerializer,
)
from .services import cancel_invoice_with_credit_note, generate_invoice_from_order


class TaxInvoiceViewSet(viewsets.ReadOnlyModelViewSet):
    """Posted invoices cannot be deleted; use cancel action to issue a Credit Note."""

    serializer_class = TaxInvoiceSerializer
    filterset_fields = ["status", "supply_type", "financial_year", "customer", "invoice_date"]
    search_fields = ["invoice_number", "customer__name", "sales_order__order_number"]

    def get_queryset(self):
        qs = TaxInvoice.objects.select_related("customer", "sales_order").prefetch_related(
            "sales_order__items", "sales_order__items__product", "sales_order__items__uom", "credit_notes"
        )
        if self.request.user.role == User.Role.SALESMAN:
            return qs.filter(sales_order__salesman=self.request.user)
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve", "pdf"):
            return [IsAuthenticated()]
        return [IsAdminRole()]

    @action(detail=False, methods=["post"], permission_classes=[IsAdminRole], url_path="generate")
    def generate(self, request):
        serializer = GenerateInvoiceInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        inv = generate_invoice_from_order(
            order_id=serializer.validated_data["sales_order_id"],
            invoice_date=serializer.validated_data.get("invoice_date"),
            user=request.user,
        )
        return Response(TaxInvoiceSerializer(inv).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    def cancel(self, request, pk=None):
        serializer = CancelInvoiceInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cn = cancel_invoice_with_credit_note(
            invoice_id=int(pk),
            reason=serializer.validated_data["reason"],
            issue_date=serializer.validated_data.get("issue_date"),
            user=request.user,
        )
        return Response(CreditNoteSerializer(cn).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"])
    def pdf(self, request, pk=None):
        invoice = self.get_object()
        pdf_bytes = render_tax_invoice_pdf(invoice)
        filename = invoice.invoice_number.replace("/", "-") + ".pdf"
        response = HttpResponse(pdf_bytes, content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response


class CreditNoteViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = CreditNote.objects.select_related("invoice", "invoice__customer").all()
    serializer_class = CreditNoteSerializer
    permission_classes = [IsAuthenticated]
