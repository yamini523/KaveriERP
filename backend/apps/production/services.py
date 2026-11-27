from decimal import Decimal
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import record_audit_log
from apps.costing.services import upsert_cost_sheet_for_run
from apps.inventory.models import StockBalance, StockLedger
from apps.inventory.services import apply_stock_movement, convert_quantity, q2, q3, q4
from apps.products.models import Product, UnitOfMeasure
from .models import BOM, BOMItem, MaterialConsumption, ProductionRun


@transaction.atomic
def create_bom(*, finished_product: Product, version_label: str, batch_size: Decimal, expected_output_qty: Decimal, output_uom: UnitOfMeasure, variance_tolerance_pct: Decimal, items_data, notes: str = "", user=None) -> BOM:
    if finished_product.item_type != Product.ItemType.FINISHED_GOOD:
        raise ValidationError("BOM can only be defined for a Finished Good product.")
    if not items_data:
        raise ValidationError("BOM must include raw material and packaging items.")

    last_bom = BOM.objects.filter(finished_product=finished_product).order_by("-version_number").first()
    next_version = (last_bom.version_number + 1) if last_bom else 1

    # Deactivate older versions when creating a new active BOM
    BOM.objects.filter(finished_product=finished_product, is_active=True).update(is_active=False)

    bom = BOM.objects.create(
        finished_product=finished_product,
        version_number=next_version,
        version_label=version_label or f"v{next_version}.0",
        batch_size=q3(Decimal(batch_size)),
        expected_output_qty=q3(Decimal(expected_output_qty)),
        output_uom=output_uom,
        variance_tolerance_pct=q2(Decimal(variance_tolerance_pct)),
        is_active=True,
        notes=notes,
        created_by=user if getattr(user, "is_authenticated", False) else None,
    )

    for item in items_data:
        material: Product = item["material"]
        uom: UnitOfMeasure = item.get("uom") or material.uom
        # Validate unit compatibility
        convert_quantity(Decimal(item["standard_qty"]), uom, material.uom, product=material)
        BOMItem.objects.create(
            bom=bom,
            material=material,
            material_role=item["material_role"],
            standard_qty=q3(Decimal(item["standard_qty"])),
            uom=uom,
        )

    record_audit_log(
        user=user,
        action="BOM_CREATED",
        entity_type="BOM",
        entity_id=bom.id,
        entity_ref=f"{finished_product.sku}-{bom.version_label}",
        new_values={"version": bom.version_label, "expected_output_qty": bom.expected_output_qty},
    )
    return bom


@transaction.atomic
def create_production_run(*, bom: BOM, run_date, planned_batches: Decimal, notes: str = "", user=None) -> ProductionRun:
    batches = q3(Decimal(planned_batches))
    if batches <= Decimal("0.000"):
        raise ValidationError("Planned batches must be greater than zero.")

    seq = ProductionRun.objects.count() + 1
    run_number = f"PR-{run_date.year}-{seq:04d}"
    while ProductionRun.objects.filter(run_number=run_number).exists():
        seq += 1
        run_number = f"PR-{run_date.year}-{seq:04d}"

    expected_output = q3(bom.expected_output_qty * (batches / bom.batch_size))

    run = ProductionRun.objects.create(
        run_number=run_number,
        bom=bom,
        finished_product=bom.finished_product,
        run_date=run_date,
        planned_batches=batches,
        expected_output_qty=expected_output,
        status=ProductionRun.Status.PLANNED,
        notes=notes,
        created_by=user if getattr(user, "is_authenticated", False) else None,
    )

    record_audit_log(
        user=user,
        action="PRODUCTION_RUN_CREATED",
        entity_type="ProductionRun",
        entity_id=run.id,
        entity_ref=run.run_number,
        new_values={"bom": bom.version_label, "planned_batches": batches, "expected_output_qty": expected_output},
    )
    return run


@transaction.atomic
def post_production_run(
    *,
    run_id: int,
    actual_good_output: Decimal,
    damaged_packaging_qty: Decimal = Decimal("0.000"),
    cartons_used: Decimal = Decimal("0.000"),
    consumptions_data: list[dict] | None = None,
    labour_cost: Decimal = Decimal("0.00"),
    utility_cost: Decimal = Decimal("0.00"),
    notes: str = "",
    user=None,
) -> ProductionRun:
    run = ProductionRun.objects.select_for_update().select_related("bom", "finished_product", "finished_product__uom").get(pk=run_id)
    if run.status == ProductionRun.Status.POSTED:
        raise ValidationError(f"Production run {run.run_number} is already posted. Duplicate posting is blocked.")

    good_output = q3(Decimal(actual_good_output))
    damaged_pkg = q3(Decimal(damaged_packaging_qty))
    cartons = q3(Decimal(cartons_used))
    if good_output <= Decimal("0.000"):
        raise ValidationError("Actual good output must be greater than zero.")
    if damaged_pkg < Decimal("0.000") or cartons < Decimal("0.000"):
        raise ValidationError("Damaged packaging and cartons used cannot be negative.")

    bom = run.bom
    tolerance = bom.variance_tolerance_pct or getattr(settings, "VARIANCE_TOLERANCE_PCT", Decimal("3.00"))
    batch_factor = run.planned_batches / bom.batch_size

    # Map explicit consumptions by material_id
    input_map = {}
    for entry in consumptions_data or []:
        mat = entry["material"]
        mat_id = mat.id if hasattr(mat, "id") else int(mat)
        input_map[mat_id] = entry

    run.consumptions.all().delete()
    any_flagged = False
    total_material_cost = Decimal("0.00")

    for bom_item in bom.items.select_related("material", "material__uom", "uom").all():
        material = bom_item.material
        planned_in_bom_uom = q3(bom_item.standard_qty * batch_factor)
        planned_qty = convert_quantity(planned_in_bom_uom, bom_item.uom, material.uom, product=material)

        if bom_item.material_role == BOMItem.MaterialRole.RAW_MATERIAL:
            if material.id in input_map:
                raw_entry = input_map[material.id]
                entry_uom = raw_entry.get("uom") or material.uom
                actual_qty = convert_quantity(Decimal(raw_entry["actual_qty"]), entry_uom, material.uom, product=material)
            else:
                actual_qty = planned_qty

            ledger = apply_stock_movement(
                product=material,
                movement_type=StockLedger.MovementType.PRODUCTION_ISSUE,
                quantity_delta=-actual_qty,
                reference_type="ProductionRun",
                reference_id=run.id,
                reference_number=run.run_number,
                user=user,
                notes=f"Raw material issued for {run.run_number}",
            )
            unit_cost = ledger.unit_cost
            line_cost = ledger.total_cost

        else:
            # PACKAGING role: distinguish primary pouches vs cartons cleanly
            mat_name_lower = material.name.lower()
            if material.id in input_map:
                pkg_entry = input_map[material.id]
                entry_uom = pkg_entry.get("uom") or material.uom
                actual_qty = convert_quantity(Decimal(pkg_entry["actual_qty"]), entry_uom, material.uom, product=material)
                ledger = apply_stock_movement(
                    product=material,
                    movement_type=StockLedger.MovementType.PRODUCTION_ISSUE,
                    quantity_delta=-actual_qty,
                    reference_type="ProductionRun",
                    reference_id=run.id,
                    reference_number=run.run_number,
                    user=user,
                    notes=f"Packaging consumed for {run.run_number}",
                )
                unit_cost = ledger.unit_cost
                line_cost = ledger.total_cost
            elif "carton" in mat_name_lower:
                actual_qty = cartons if cartons > Decimal("0.000") else Decimal("0.000")
                if actual_qty > Decimal("0.000"):
                    ledger = apply_stock_movement(
                        product=material,
                        movement_type=StockLedger.MovementType.PRODUCTION_ISSUE,
                        quantity_delta=-actual_qty,
                        reference_type="ProductionRun",
                        reference_id=run.id,
                        reference_number=run.run_number,
                        user=user,
                        notes=f"Cartons used in {run.run_number}",
                    )
                    unit_cost = ledger.unit_cost
                    line_cost = ledger.total_cost
                else:
                    bal = StockBalance.objects.filter(product=material).first()
                    unit_cost = bal.weighted_avg_cost if bal else Decimal("0.0000")
                    line_cost = Decimal("0.00")
            else:
                # Primary pouch/pack: deduct good packets + damaged pouches separately in ledger
                actual_qty = q3(good_output + damaged_pkg)
                good_ledger = apply_stock_movement(
                    product=material,
                    movement_type=StockLedger.MovementType.PRODUCTION_ISSUE,
                    quantity_delta=-good_output,
                    reference_type="ProductionRun",
                    reference_id=run.id,
                    reference_number=run.run_number,
                    user=user,
                    notes=f"Pouches packed for {good_output} good packets ({run.run_number})",
                )
                dmg_cost = Decimal("0.00")
                if damaged_pkg > Decimal("0.000"):
                    dmg_ledger = apply_stock_movement(
                        product=material,
                        movement_type=StockLedger.MovementType.PACKAGING_WASTAGE,
                        quantity_delta=-damaged_pkg,
                        reference_type="ProductionRun",
                        reference_id=run.id,
                        reference_number=run.run_number,
                        user=user,
                        notes=f"Damaged pouches wastage in {run.run_number}",
                    )
                    dmg_cost = dmg_ledger.total_cost
                unit_cost = good_ledger.unit_cost
                line_cost = q2(good_ledger.total_cost + dmg_cost)

        variance_qty = q3(actual_qty - planned_qty)
        variance_pct = q2((variance_qty / planned_qty) * Decimal("100")) if planned_qty > Decimal("0.000") else Decimal("0.00")
        is_item_flagged = abs(variance_pct) > tolerance
        if is_item_flagged:
            any_flagged = True

        total_material_cost = q2(total_material_cost + line_cost)

        MaterialConsumption.objects.create(
            production_run=run,
            material=material,
            material_role=bom_item.material_role,
            planned_qty=planned_qty,
            actual_qty=actual_qty,
            uom=material.uom,
            variance_qty=variance_qty,
            variance_pct=variance_pct,
            is_variance_flagged=is_item_flagged,
            unit_cost_at_issue=unit_cost,
            total_cost=line_cost,
        )

    # Yield variance & wastage percentage
    yield_variance_pct = q2(((good_output - run.expected_output_qty) / run.expected_output_qty) * Decimal("100"))
    if abs(yield_variance_pct) > tolerance:
        any_flagged = True

    total_pouches = good_output + damaged_pkg
    wastage_pct = q2((damaged_pkg / total_pouches) * Decimal("100")) if total_pouches > Decimal("0.000") else Decimal("0.00")

    # Add finished goods output to FG inventory
    estimated_unit_fg_cost = q4((total_material_cost + Decimal(labour_cost) + Decimal(utility_cost)) / good_output)
    apply_stock_movement(
        product=run.finished_product,
        movement_type=StockLedger.MovementType.PRODUCTION_OUTPUT,
        quantity_delta=good_output,
        unit_cost=estimated_unit_fg_cost,
        reference_type="ProductionRun",
        reference_id=run.id,
        reference_number=run.run_number,
        user=user,
        notes=f"Good finished packets output from {run.run_number}",
    )

    old_status = run.status
    run.actual_good_output = good_output
    run.damaged_packaging_qty = damaged_pkg
    run.cartons_used = cartons
    run.yield_variance_pct = yield_variance_pct
    run.wastage_pct = wastage_pct
    run.is_variance_flagged = any_flagged
    run.status = ProductionRun.Status.POSTED
    run.posted_by = user if getattr(user, "is_authenticated", False) else None
    run.posted_at = timezone.now()
    if notes:
        run.notes = notes
    run.save()

    # Generate Cost Sheet
    upsert_cost_sheet_for_run(
        run=run,
        labour_cost=Decimal(labour_cost),
        utility_cost=Decimal(utility_cost),
        user=user,
    )

    record_audit_log(
        user=user,
        action="PRODUCTION_RUN_POSTED",
        entity_type="ProductionRun",
        entity_id=run.id,
        entity_ref=run.run_number,
        old_values={"status": old_status},
        new_values={
            "status": run.status,
            "actual_good_output": good_output,
            "damaged_packaging_qty": damaged_pkg,
            "cartons_used": cartons,
            "yield_variance_pct": yield_variance_pct,
            "wastage_pct": wastage_pct,
            "is_variance_flagged": any_flagged,
        },
    )
    return run
