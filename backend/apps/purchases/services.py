from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import record_audit_log
from apps.inventory.models import StockLedger
from apps.inventory.services import apply_stock_movement, convert_quantity, q2, q3, q4
from apps.products.models import Product, UnitOfMeasure
from apps.suppliers.models import Supplier
from .models import PurchaseOrder, PurchaseOrderItem


@transaction.atomic
def create_purchase_order(*, supplier: Supplier, order_date, expected_date=None, notes="", items_data, user, receive_immediately=False) -> PurchaseOrder:
    if not items_data:
        raise ValidationError("Purchase order must contain at least one line item.")

    seq = PurchaseOrder.objects.count() + 1
    po_number = f"PO-{order_date.year}-{seq:04d}"
    while PurchaseOrder.objects.filter(po_number=po_number).exists():
        seq += 1
        po_number = f"PO-{order_date.year}-{seq:04d}"

    po = PurchaseOrder.objects.create(
        po_number=po_number,
        supplier=supplier,
        order_date=order_date,
        expected_date=expected_date or order_date,
        status=PurchaseOrder.Status.DRAFT,
        notes=notes,
        created_by=user if getattr(user, "is_authenticated", False) else None,
    )

    total_amount = Decimal("0.00")
    for item in items_data:
        product: Product = item["product"]
        if product.item_type == Product.ItemType.FINISHED_GOOD:
            raise ValidationError(f"Finished good '{product.name}' cannot be purchased on a raw-material PO.")
        qty = q3(Decimal(item["quantity_ordered"]))
        if qty <= Decimal("0.000"):
            raise ValidationError(f"Quantity must be greater than zero for {product.name}.")
        uom: UnitOfMeasure = item.get("uom") or product.uom
        convert_quantity(qty, uom, product.uom, product=product)  # validate compatible unit
        unit_price = q4(Decimal(item["unit_price"]))
        if unit_price < Decimal("0.0000"):
            raise ValidationError(f"Unit price cannot be negative for {product.name}.")
        line_total = q2(qty * unit_price)
        total_amount = q2(total_amount + line_total)

        PurchaseOrderItem.objects.create(
            purchase_order=po,
            product=product,
            quantity_ordered=qty,
            uom=uom,
            unit_price=unit_price,
            line_total=line_total,
        )

    po.total_amount = total_amount
    po.save(update_fields=["total_amount"])

    record_audit_log(
        user=user,
        action="PURCHASE_ORDER_CREATED",
        entity_type="PurchaseOrder",
        entity_id=po.id,
        entity_ref=po.po_number,
        new_values={"supplier": supplier.name, "total_amount": total_amount},
    )

    if receive_immediately:
        return receive_purchase_order(po_id=po.id, user=user)
    return po


@transaction.atomic
def receive_purchase_order(*, po_id: int, received_items_map: dict[int, Decimal] | None = None, user=None) -> PurchaseOrder:
    po = PurchaseOrder.objects.select_for_update().get(pk=po_id)
    if po.status == PurchaseOrder.Status.RECEIVED:
        raise ValidationError(f"Purchase order {po.po_number} has already been received. Duplicate posting is blocked.")
    if po.status == PurchaseOrder.Status.CANCELLED:
        raise ValidationError(f"Cancelled purchase order {po.po_number} cannot be received.")

    actual_total = Decimal("0.00")
    for item in po.items.select_related("product", "product__uom", "uom").all():
        qty_in_order_uom = q3(Decimal(received_items_map[item.id])) if (received_items_map and item.id in received_items_map) else item.quantity_ordered
        if qty_in_order_uom <= Decimal("0.000"):
            raise ValidationError(f"Received quantity must be greater than zero for {item.product.name}.")

        base_qty = convert_quantity(qty_in_order_uom, item.uom, item.product.uom, product=item.product)
        line_total = q2(qty_in_order_uom * item.unit_price)
        base_unit_cost = q4(line_total / base_qty)
        actual_total = q2(actual_total + line_total)

        item.quantity_received = qty_in_order_uom
        item.line_total = line_total
        item.save(update_fields=["quantity_received", "line_total"])

        apply_stock_movement(
            product=item.product,
            movement_type=StockLedger.MovementType.PURCHASE_RECEIPT,
            quantity_delta=base_qty,
            unit_cost=base_unit_cost,
            reference_type="PurchaseOrder",
            reference_id=po.id,
            reference_number=po.po_number,
            user=user,
            notes=f"Purchase receipt from {po.supplier.name} ({po.po_number})",
        )

    old_status = po.status
    po.status = PurchaseOrder.Status.RECEIVED
    po.total_amount = actual_total
    po.received_by = user if getattr(user, "is_authenticated", False) else None
    po.received_at = timezone.now()
    po.save(update_fields=["status", "total_amount", "received_by", "received_at"])

    record_audit_log(
        user=user,
        action="PURCHASE_ORDER_RECEIVED",
        entity_type="PurchaseOrder",
        entity_id=po.id,
        entity_ref=po.po_number,
        old_values={"status": old_status},
        new_values={"status": po.status, "total_amount": actual_total},
    )
    return po
