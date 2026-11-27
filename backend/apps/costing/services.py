from decimal import Decimal
from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.audit.services import record_audit_log
from apps.inventory.services import q2, q4
from apps.production.models import BOMItem, ProductionRun
from apps.products.views import resolve_product_selling_price
from .models import ProductionCostSheet


@transaction.atomic
def upsert_cost_sheet_for_run(
    *,
    run: ProductionRun,
    labour_cost: Decimal = Decimal("0.00"),
    utility_cost: Decimal = Decimal("0.00"),
    user=None,
    methodology_notes: str = "",
) -> ProductionCostSheet:
    if run.status != ProductionRun.Status.POSTED:
        raise ValidationError("Cost sheet can only be calculated for a posted production run.")
    if Decimal(labour_cost) < Decimal("0.00") or Decimal(utility_cost) < Decimal("0.00"):
        raise ValidationError("Labour and utility overheads cannot be negative.")

    consumptions = run.consumptions.select_related("material").all()
    raw_material_cost = q2(
        sum((c.total_cost for c in consumptions if c.material_role == BOMItem.MaterialRole.RAW_MATERIAL), Decimal("0.00"))
    )
    packaging_cost = q2(
        sum((c.total_cost for c in consumptions if c.material_role == BOMItem.MaterialRole.PACKAGING), Decimal("0.00"))
    )

    # Damaged packaging cost comes from pouch wastage ledger / consumption proportion
    damaged_pkg_cost = Decimal("0.00")
    if run.damaged_packaging_qty > Decimal("0.000"):
        for c in consumptions:
            if c.material_role == BOMItem.MaterialRole.PACKAGING and "pouch" in c.material.name.lower():
                damaged_pkg_cost = q2(run.damaged_packaging_qty * c.unit_cost_at_issue)
                break

    labour = q2(Decimal(labour_cost))
    utility = q2(Decimal(utility_cost))
    total_cost = q2(raw_material_cost + packaging_cost + labour + utility)
    good_qty = run.actual_good_output

    if good_qty <= Decimal("0.000"):
        raise ValidationError("Actual good output must be greater than zero to allocate cost per packet.")

    cost_per_packet = q4(total_cost / good_qty)
    selling_price = resolve_product_selling_price(run.finished_product, customer_type="ALL", on_date=run.run_date)
    margin_per_packet = q4(selling_price - cost_per_packet)
    margin_pct = q2((margin_per_packet / selling_price) * Decimal("100")) if selling_price > Decimal("0.00") else Decimal("0.00")

    default_notes = (
        "Materials valued using Weighted-Average Cost at time of issue; "
        "damaged packaging cost included in run packaging cost; "
        "labour & gas/electricity overheads allocated equally across actual good output packets."
    )

    existing = ProductionCostSheet.objects.filter(production_run=run).first()
    old_values = (
        {
            "labour_cost": existing.labour_cost,
            "utility_cost": existing.utility_cost,
            "total_production_cost": existing.total_production_cost,
            "cost_per_good_packet": existing.cost_per_good_packet,
        }
        if existing
        else None
    )

    sheet, _created = ProductionCostSheet.objects.update_or_create(
        production_run=run,
        defaults={
            "raw_material_cost": raw_material_cost,
            "packaging_cost": packaging_cost,
            "damaged_packaging_cost": damaged_pkg_cost,
            "labour_cost": labour,
            "utility_cost": utility,
            "total_production_cost": total_cost,
            "good_output_qty": good_qty,
            "cost_per_good_packet": cost_per_packet,
            "selling_price_per_packet": selling_price,
            "estimated_gross_margin_per_packet": margin_per_packet,
            "estimated_gross_margin_pct": margin_pct,
            "methodology_notes": methodology_notes or default_notes,
            "updated_by": user if getattr(user, "is_authenticated", False) else None,
        },
    )

    record_audit_log(
        user=user,
        action="COST_SHEET_UPDATED" if existing else "COST_SHEET_CREATED",
        entity_type="ProductionCostSheet",
        entity_id=sheet.id,
        entity_ref=run.run_number,
        old_values=old_values,
        new_values={
            "raw_material_cost": raw_material_cost,
            "packaging_cost": packaging_cost,
            "labour_cost": labour,
            "utility_cost": utility,
            "total_production_cost": total_cost,
            "cost_per_good_packet": cost_per_packet,
            "estimated_gross_margin_pct": margin_pct,
        },
    )
    return sheet
