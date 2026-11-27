from datetime import date
from decimal import Decimal
from django.db.models import Q
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.permissions import IsMasterDataEditorOrReadOnly
from apps.audit.services import record_audit_log
from .models import GSTTaxSlab, PriceList, Product, UnitOfMeasure
from .serializers import (
    GSTTaxSlabSerializer,
    PriceListSerializer,
    ProductSerializer,
    UnitOfMeasureSerializer,
)


def resolve_product_selling_price(product: Product, customer_type: str = "ALL", on_date: date | None = None) -> Decimal:
    """Resolve active configured selling price from PriceList, falling back to Product.selling_price."""
    ref_date = on_date or date.today()
    entry = (
        PriceList.objects.filter(
            product=product,
            is_active=True,
            effective_from__lte=ref_date,
        )
        .filter(Q(customer_type=customer_type) | Q(customer_type=PriceList.CustomerType.ALL))
        .order_by("-customer_type", "-effective_from", "-id")
        .first()
    )
    if entry:
        return entry.unit_price
    return product.selling_price


class UnitOfMeasureViewSet(viewsets.ModelViewSet):
    queryset = UnitOfMeasure.objects.all()
    serializer_class = UnitOfMeasureSerializer
    permission_classes = [IsMasterDataEditorOrReadOnly]
    filterset_fields = ["category"]
    search_fields = ["code", "name"]


class GSTTaxSlabViewSet(viewsets.ModelViewSet):
    queryset = GSTTaxSlab.objects.all()
    serializer_class = GSTTaxSlabSerializer
    permission_classes = [IsMasterDataEditorOrReadOnly]
    search_fields = ["name", "hsn_code"]


class ProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.select_related("uom", "gst_slab", "stock_balance").all()
    serializer_class = ProductSerializer
    permission_classes = [IsMasterDataEditorOrReadOnly]
    filterset_fields = ["item_type", "is_active"]
    search_fields = ["sku", "name", "pack_size"]

    def perform_create(self, serializer):
        obj = serializer.save()
        record_audit_log(
            user=self.request.user,
            action="PRODUCT_CREATED",
            entity_type="Product",
            entity_id=obj.id,
            entity_ref=obj.sku,
            new_values={"name": obj.name, "item_type": obj.item_type, "selling_price": obj.selling_price},
        )

    @action(detail=True, methods=["get"], permission_classes=[IsAuthenticated])
    def price(self, request, pk=None):
        product = self.get_object()
        customer_type = request.query_params.get("customer_type", "ALL")
        resolved = resolve_product_selling_price(product, customer_type=customer_type)
        gst_rate = product.gst_slab.rate_pct if product.gst_slab else Decimal("0.00")
        return Response({"product_id": product.id, "unit_price": str(resolved), "gst_rate_pct": str(gst_rate)})


class PriceListViewSet(viewsets.ModelViewSet):
    queryset = PriceList.objects.select_related("product").all()
    serializer_class = PriceListSerializer
    permission_classes = [IsMasterDataEditorOrReadOnly]
    filterset_fields = ["product", "customer_type", "is_active"]
