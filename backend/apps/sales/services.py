from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import record_audit_log
from apps.customers.models import Customer
from apps.inventory.models import StockBalance, StockLedger
from apps.inventory.services import apply_stock_movement, convert_quantity, q2, q3
from apps.products.models import Product
from apps.products.views import resolve_product_selling_price
from .models import SalesOrder, SalesOrderItem


@transaction.atomic
def create_sales_order(*, customer: Customer, salesman, order_date, items_data, notes: str = "") -> SalesOrder:
    if not items_data:
        raise ValidationError("Sales order must contain at least one product line item.")

    seq = SalesOrder.objects.count() + 1
    order_number = f"SO-{order_date.year}-{seq:04d}"
    while SalesOrder.objects.filter(order_number=order_number).exists():
        seq += 1
        order_number = f"SO-{order_date.year}-{seq:04d}"

    order = SalesOrder.objects.create(
        order_number=order_number,
        customer=customer,
        salesman=salesman,
        order_date=order_date,
        status=SalesOrder.Status.SUBMITTED,
        notes=notes,
    )

    subtotal = Decimal("0.00")
    gst_total = Decimal("0.00")
    for item in items_data:
        product: Product = item["product"]
        if product.item_type != Product.ItemType.FINISHED_GOOD:
            raise ValidationError(f"Only finished goods can be sold. '{product.name}' is {product.get_item_type_display()}.")
        qty = q3(Decimal(item["quantity"]))
        if qty <= Decimal("0.000"):
            raise ValidationError(f"Order quantity must be greater than zero for {product.name}.")

        uom = item.get("uom") or product.uom
        base_qty = convert_quantity(qty, uom, product.uom, product=product)
        # Retrieve configured selling price from PriceList (or Product fallback)
        unit_price = resolve_product_selling_price(product, customer_type=customer.customer_type, on_date=order_date)
        gst_rate = product.gst_slab.rate_pct if product.gst_slab else Decimal("0.00")
        taxable = q2(base_qty * unit_price)
        gst_amt = q2((taxable * gst_rate) / Decimal("100"))
        line_total = q2(taxable + gst_amt)

        subtotal = q2(subtotal + taxable)
        gst_total = q2(gst_total + gst_amt)

        SalesOrderItem.objects.create(
            sales_order=order,
            product=product,
            quantity=base_qty,
            uom=product.uom,
            unit_price=unit_price,
            gst_rate_pct=gst_rate,
            taxable_amount=taxable,
            gst_amount=gst_amt,
            line_total=line_total,
        )

    order.subtotal = subtotal
    order.gst_total = gst_total
    order.grand_total = q2(subtotal + gst_total)
    order.save(update_fields=["subtotal", "gst_total", "grand_total"])

    record_audit_log(
        user=salesman,
        action="SALES_ORDER_SUBMITTED",
        entity_type="SalesOrder",
        entity_id=order.id,
        entity_ref=order.order_number,
        new_values={
            "customer": customer.name,
            "subtotal": subtotal,
            "gst_total": gst_total,
            "grand_total": order.grand_total,
        },
    )
    return order


def check_order_stock_availability(order: SalesOrder) -> dict:
    shortages = []
    all_sufficient = True
    for item in order.items.select_related("product", "uom").all():
        bal = StockBalance.objects.filter(product=item.product).first()
        available = bal.quantity_on_hand if bal else Decimal("0.000")
        shortage = q3(max(Decimal("0.000"), item.quantity - available))
        if shortage > Decimal("0.000"):
            all_sufficient = False
            shortages.append(
                {
                    "product_id": item.product.id,
                    "product_name": item.product.name,
                    "requested_qty": str(item.quantity),
                    "available_qty": str(available),
                    "shortage_qty": str(shortage),
                    "uom_code": item.uom.code,
                }
            )
    return {"sufficient": all_sufficient, "shortages": shortages}


@transaction.atomic
def edit_submitted_sales_order(*, order_id: int, items_updates: list[dict], notes: str | None, user) -> SalesOrder:
    order = SalesOrder.objects.select_for_update().get(pk=order_id)
    if order.status != SalesOrder.Status.SUBMITTED:
        raise ValidationError(f"Only SUBMITTED orders can be edited. Current status: {order.status}.")
    if not items_updates:
        raise ValidationError("Order must contain at least one item.")

    old_snapshot = [
        {
            "id": it.id,
            "product_sku": it.product.sku,
            "quantity": str(it.quantity),
            "unit_price": str(it.unit_price),
        }
        for it in order.items.select_related("product").all()
    ]

    item_map = {it.id: it for it in order.items.select_related("product", "product__gst_slab").all()}
    subtotal = Decimal("0.00")
    gst_total = Decimal("0.00")

    for upd in items_updates:
        item_id = upd["id"]
        if item_id not in item_map:
            raise ValidationError(f"Order item {item_id} does not belong to {order.order_number}.")
        item = item_map[item_id]
        new_qty = q3(Decimal(upd["quantity"]))
        new_price = q2(Decimal(upd["unit_price"]))
        if new_qty <= Decimal("0.000"):
            raise ValidationError(f"Quantity must be greater than zero for {item.product.name}.")
        if new_price < Decimal("0.00"):
            raise ValidationError(f"Unit price cannot be negative for {item.product.name}.")

        taxable = q2(new_qty * new_price)
        gst_amt = q2((taxable * item.gst_rate_pct) / Decimal("100"))
        line_total = q2(taxable + gst_amt)

        item.quantity = new_qty
        item.unit_price = new_price
        item.taxable_amount = taxable
        item.gst_amount = gst_amt
        item.line_total = line_total
        item.save(update_fields=["quantity", "unit_price", "taxable_amount", "gst_amount", "line_total"])

        subtotal = q2(subtotal + taxable)
        gst_total = q2(gst_total + gst_amt)

    order.subtotal = subtotal
    order.gst_total = gst_total
    order.grand_total = q2(subtotal + gst_total)
    if notes is not None:
        order.notes = notes
    order.save(update_fields=["subtotal", "gst_total", "grand_total", "notes"])

    new_snapshot = [
        {
            "id": it.id,
            "product_sku": it.product.sku,
            "quantity": str(it.quantity),
            "unit_price": str(it.unit_price),
        }
        for it in order.items.select_related("product").all()
    ]
    record_audit_log(
        user=user,
        action="SALES_ORDER_EDITED",
        entity_type="SalesOrder",
        entity_id=order.id,
        entity_ref=order.order_number,
        old_values={"items": old_snapshot},
        new_values={"items": new_snapshot, "grand_total": order.grand_total},
    )
    return order


@transaction.atomic
def approve_sales_order(*, order_id: int, user) -> SalesOrder:
    order = SalesOrder.objects.select_for_update().get(pk=order_id)
    if order.status != SalesOrder.Status.SUBMITTED:
        raise ValidationError(f"Only SUBMITTED orders can be approved. Current status: {order.status}.")

    # Lock stock balance rows and check availability
    shortages = []
    for item in order.items.select_related("product", "uom").all():
        StockBalance.objects.get_or_create(product=item.product)
        bal = StockBalance.objects.select_for_update().get(product=item.product)
        if bal.quantity_on_hand < item.quantity:
            shortage = q3(item.quantity - bal.quantity_on_hand)
            shortages.append(
                {
                    "product_id": item.product.id,
                    "product_name": item.product.name,
                    "available_qty": str(bal.quantity_on_hand),
                    "requested_qty": str(item.quantity),
                    "shortage_qty": str(shortage),
                    "uom_code": item.uom.code,
                }
            )

    if shortages:
        first = shortages[0]
        raise ValidationError(
            {
                "detail": (
                    f"Insufficient stock to approve {order.order_number} for {first['product_name']}. "
                    f"Available: {first['available_qty']} {first['uom_code']}, "
                    f"Requested: {first['requested_qty']} {first['uom_code']}, "
                    f"Shortage: {first['shortage_qty']} {first['uom_code']}."
                ),
                "shortages": shortages,
            }
        )

    order.status = SalesOrder.Status.APPROVED
    order.approved_by = user
    order.approved_at = timezone.now()
    order.save(update_fields=["status", "approved_by", "approved_at"])

    record_audit_log(
        user=user,
        action="SALES_ORDER_APPROVED",
        entity_type="SalesOrder",
        entity_id=order.id,
        entity_ref=order.order_number,
        old_values={"status": SalesOrder.Status.SUBMITTED},
        new_values={"status": SalesOrder.Status.APPROVED},
    )
    return order


@transaction.atomic
def reject_sales_order(*, order_id: int, reason: str, user) -> SalesOrder:
    order = SalesOrder.objects.select_for_update().get(pk=order_id)
    if order.status != SalesOrder.Status.SUBMITTED:
        raise ValidationError(f"Only SUBMITTED orders can be rejected. Current status: {order.status}.")

    order.status = SalesOrder.Status.REJECTED
    order.rejection_reason = reason
    order.save(update_fields=["status", "rejection_reason"])

    record_audit_log(
        user=user,
        action="SALES_ORDER_REJECTED",
        entity_type="SalesOrder",
        entity_id=order.id,
        entity_ref=order.order_number,
        old_values={"status": SalesOrder.Status.SUBMITTED},
        new_values={"status": SalesOrder.Status.REJECTED, "reason": reason},
    )
    return order


@transaction.atomic
def dispatch_sales_order(*, order_id: int, user) -> SalesOrder:
    order = SalesOrder.objects.select_for_update().get(pk=order_id)
    if order.status == SalesOrder.Status.DISPATCHED:
        raise ValidationError(f"Order {order.order_number} is already dispatched. Duplicate dispatch is blocked.")
    if order.status != SalesOrder.Status.INVOICED:
        raise ValidationError("Order must be INVOICED before goods can be dispatched.")

    for item in order.items.select_related("product", "uom").all():
        apply_stock_movement(
            product=item.product,
            movement_type=StockLedger.MovementType.SALES_DISPATCH,
            quantity_delta=-item.quantity,
            reference_type="SalesOrder",
            reference_id=order.id,
            reference_number=order.order_number,
            user=user,
            notes=f"Dispatched {order.order_number} to {order.customer.name}",
        )

    order.status = SalesOrder.Status.DISPATCHED
    order.dispatched_by = user
    order.dispatched_at = timezone.now()
    order.save(update_fields=["status", "dispatched_by", "dispatched_at"])

    record_audit_log(
        user=user,
        action="SALES_ORDER_DISPATCHED",
        entity_type="SalesOrder",
        entity_id=order.id,
        entity_ref=order.order_number,
        old_values={"status": SalesOrder.Status.INVOICED},
        new_values={"status": SalesOrder.Status.DISPATCHED},
    )
    return order
