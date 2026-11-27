from rest_framework import viewsets
from apps.accounts.permissions import IsMasterDataEditorOrReadOnly
from apps.audit.services import record_audit_log
from .models import Supplier
from .serializers import SupplierSerializer


class SupplierViewSet(viewsets.ModelViewSet):
    queryset = Supplier.objects.all()
    serializer_class = SupplierSerializer
    permission_classes = [IsMasterDataEditorOrReadOnly]
    filterset_fields = ["state", "is_active"]
    search_fields = ["code", "name", "gstin", "city"]

    def perform_create(self, serializer):
        obj = serializer.save()
        record_audit_log(
            user=self.request.user,
            action="SUPPLIER_CREATED",
            entity_type="Supplier",
            entity_id=obj.id,
            entity_ref=obj.code,
            new_values={"name": obj.name, "state": obj.state},
        )
