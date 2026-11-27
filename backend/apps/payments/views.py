from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminOrOwner, IsAdminRole
from .models import PaymentReceipt
from .serializers import PaymentCreateSerializer, PaymentReceiptSerializer
from .services import get_customer_receivables_and_ageing, record_payment


class PaymentReceiptViewSet(viewsets.ModelViewSet):
    queryset = PaymentReceipt.objects.select_related("invoice", "customer", "recorded_by").all()
    serializer_class = PaymentReceiptSerializer
    filterset_fields = ["invoice", "customer", "payment_mode", "payment_date"]
    search_fields = ["receipt_number", "invoice__invoice_number", "customer__name", "reference_no"]
    http_method_names = ["get", "post", "head", "options"]

    def get_permissions(self):
        if self.action in ("list", "retrieve", "ageing"):
            return [IsAdminOrOwner()]
        return [IsAdminRole()]

    def create(self, request, *args, **kwargs):
        serializer = PaymentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        receipt = record_payment(
            invoice_id=data["invoice"],
            payment_date=data["payment_date"],
            amount=data["amount"],
            payment_mode=data["payment_mode"],
            reference_no=data.get("reference_no", ""),
            notes=data.get("notes", ""),
            user=request.user,
        )
        return Response(PaymentReceiptSerializer(receipt).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["get"], permission_classes=[IsAdminOrOwner])
    def ageing(self, request):
        return Response({"results": get_customer_receivables_and_ageing()})
