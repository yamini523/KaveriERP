from rest_framework import viewsets
from apps.accounts.permissions import IsMasterDataEditorOrReadOnly
from apps.audit.services import record_audit_log
from .models import Customer
from .serializers import CustomerSerializer


class CustomerViewSet(viewsets.ModelViewSet):
    queryset = Customer.objects.all()
    serializer_class = CustomerSerializer
    permission_classes = [IsMasterDataEditorOrReadOnly]
    filterset_fields = ["customer_type", "state", "is_active"]
    search_fields = ["code", "name", "gstin", "city", "state"]

    def perform_create(self, serializer):
        obj = serializer.save()
        record_audit_log(
            user=self.request.user,
            action="CUSTOMER_CREATED",
            entity_type="Customer",
            entity_id=obj.id,
            entity_ref=obj.code,
            new_values={"name": obj.name, "state": obj.state, "type": obj.customer_type},
        )

    def perform_update(self, serializer):
        old_state = {"name": serializer.instance.name, "state": serializer.instance.state, "gstin": serializer.instance.gstin}
        obj = serializer.save()
        record_audit_log(
            user=self.request.user,
            action="CUSTOMER_UPDATED",
            entity_type="Customer",
            entity_id=obj.id,
            entity_ref=obj.code,
            old_values=old_state,
            new_values={"name": obj.name, "state": obj.state, "gstin": obj.gstin},
        )
