from decimal import Decimal, ROUND_HALF_UP
from django.db import transaction
from django.db.models import Sum
from rest_framework.exceptions import ValidationError

from apps.audit.services import record_audit_log
from apps.products.models import Product, UnitOfMeasure
from .models import StockBalance, StockLedger


def q2(val: Decimal) -> Decimal:
    return Decimal(val).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def q3(val: Decimal) -> Decimal:
    return Decimal(val).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)


def q4(val: Decimal) -> Decimal:
    return Decimal(val).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)


def convert_quantity(
    quantity: Decimal,
    from_uom: UnitOfMeasure,
    to_uom: UnitOfMeasure,
    product: Product | None = None,
) -> Decimal:
    """Convert quantities within the same UOM category; supports carton <-> packet via product.packets_per_carton."""
    if from_uom.id == to_uom.id:
        return q3(Decimal(quantity))
    if from_uom.category != to_uom.category:
        raise ValidationError(
            f"Incompatible unit conversion: cannot convert '{from_uom.code}' ({from_uom.category}) "
            f"to '{to_uom.code}' ({to_uom.category})."
        )
    if from_uom.code == "carton" and to_uom.code == "packet":
        factor = Decimal(product.packets_per_carton if product and product.packets_per_carton else 20)
        return q3(Decimal(quantity) * factor)
    if from_uom.code == "packet" and to_uom.code == "carton":
        factor = Decimal(product.packets_per_carton if product and product.packets_per_carton else 20)
        return q3(Decimal(quantity) / factor)
    base_qty = Decimal(quantity) * from_uom.multiplier_to_base
    return q3(base_qty / to_uom.multiplier_to_base)


@transaction.atomic
def apply_stock_movement(
    *,
    product: Product,
    movement_type: str,
    quantity_delta: Decimal,
    unit_cost: Decimal | None = None,
    reference_type: str,
    reference_id: int | None,
    reference_number: str,
    user=None,
    notes: str = "",
    allow_negative_adjustment: bool = False,
) -> StockLedger:
    """
    Atomically updates StockBalance (with PostgreSQL row-level lock) and appends an immutable StockLedger record.
    Calculates weighted-average valuation on inbound receipts and protects against negative stock.
    """
    delta = q3(Decimal(quantity_delta))
    if delta == Decimal("0.000"):
        raise ValidationError(f"Stock movement quantity cannot be zero for {product.name}.")

    StockBalance.objects.get_or_create(product=product)
    balance = StockBalance.objects.select_for_update().get(product=product)

    old_qty = balance.quantity_on_hand
    old_avg = balance.weighted_avg_cost
    old_val = balance.total_value
    new_qty = q3(old_qty + delta)

    if new_qty < Decimal("0.000") and not (
        movement_type == StockLedger.MovementType.CONTROLLED_ADJUSTMENT and allow_negative_adjustment
    ):
        shortage = q3(abs(new_qty))
        raise ValidationError(
            {
                "detail": (
                    f"Insufficient stock for {product.name}. "
                    f"Available: {old_qty} {product.uom.code}, "
                    f"Requested: {abs(delta)} {product.uom.code}, "
                    f"Shortage: {shortage} {product.uom.code}."
                ),
                "product_id": product.id,
                "product_name": product.name,
                "available_qty": str(old_qty),
                "requested_qty": str(abs(delta)),
                "shortage_qty": str(shortage),
                "uom": product.uom.code,
            }
        )

    if delta > Decimal("0.000"):
        eff_unit_cost = q4(Decimal(unit_cost)) if unit_cost is not None else old_avg
        movement_total_cost = q2(delta * eff_unit_cost)
        new_total_val = q2(old_val + movement_total_cost)
        new_avg = q4(new_total_val / new_qty) if new_qty > Decimal("0.000") else Decimal("0.0000")
    else:
        eff_unit_cost = q4(old_avg)
        movement_total_cost = q2(abs(delta) * eff_unit_cost)
        new_total_val = q2(max(Decimal("0.00"), old_val - movement_total_cost)) if new_qty > Decimal("0.000") else Decimal("0.00")
        new_avg = q4(new_total_val / new_qty) if new_qty > Decimal("0.000") else Decimal("0.0000")

    balance.quantity_on_hand = new_qty
    balance.weighted_avg_cost = new_avg
    balance.total_value = new_total_val
    balance.save(update_fields=["quantity_on_hand", "weighted_avg_cost", "total_value", "updated_at"])

    ledger_entry = StockLedger.objects.create(
        product=product,
        movement_type=movement_type,
        quantity_delta=delta,
        unit_cost=eff_unit_cost,
        total_cost=movement_total_cost,
        balance_after=new_qty,
        avg_cost_after=new_avg,
        reference_type=reference_type,
        reference_id=reference_id,
        reference_number=reference_number,
        notes=notes,
        created_by=user if getattr(user, "is_authenticated", False) else None,
    )

    record_audit_log(
        user=user,
        action=f"STOCK_{movement_type}",
        entity_type="StockLedger",
        entity_id=ledger_entry.id,
        entity_ref=reference_number,
        old_values={"product": product.name, "quantity_on_hand": old_qty, "weighted_avg_cost": old_avg},
        new_values={
            "movement_type": movement_type,
            "quantity_delta": delta,
            "unit_cost": eff_unit_cost,
            "balance_after": new_qty,
            "avg_cost_after": new_avg,
        },
    )
    return ledger_entry


def reconcile_balance_from_ledger(product: Product) -> Decimal:
    """Recompute stock balance strictly by summing immutable StockLedger entries."""
    agg = StockLedger.objects.filter(product=product).aggregate(total=Sum("quantity_delta"))
    return q3(agg["total"] or Decimal("0.000"))
