from datetime import date
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.audit.models import AuditLog
from apps.audit.services import record_audit_log
from apps.costing.models import ProductionCostSheet
from apps.costing.services import upsert_cost_sheet_for_run
from apps.customers.models import Customer
from apps.inventory.models import StockBalance, StockLedger
from apps.inventory.services import apply_stock_movement
from apps.invoicing.models import CreditNote, TaxInvoice
from apps.invoicing.services import generate_invoice_from_order
from apps.payments.models import PaymentReceipt
from apps.payments.services import record_payment
from apps.production.models import BOM, BOMItem, ProductionRun
from apps.production.services import create_bom, create_production_run, post_production_run
from apps.products.models import GSTTaxSlab, PriceList, Product, UnitOfMeasure
from apps.purchases.models import PurchaseOrder
from apps.purchases.services import create_purchase_order
from apps.sales.models import SalesOrder
from apps.sales.services import approve_sales_order, create_sales_order, dispatch_sales_order
from apps.suppliers.models import Supplier

User = get_user_model()


def seed_benchmark_master_data(default_password: str = "Kaveri@2026", reset_transactions: bool = False):
    with transaction.atomic():
        if reset_transactions:
            PaymentReceipt.objects.all().delete()
            CreditNote.objects.all().delete()
            TaxInvoice.objects.all().delete()
            SalesOrder.objects.all().delete()
            ProductionCostSheet.objects.all().delete()
            ProductionRun.objects.all().delete()
            PurchaseOrder.objects.all().delete()
            StockLedger.objects.all().delete()
            StockBalance.objects.all().delete()
            AuditLog.objects.all().delete()

        # Users for all 4 roles (including 10 field salesmen)
        role_users = [
            ("admin", "Plant Administrator", "admin@kaverifoods.in", User.Role.ADMIN, True),
            ("salesman_a", "Salesman A (Karthik Subramanian)", "salesman.a@kaverifoods.in", User.Role.SALESMAN, False),
            ("salesman_b", "Salesman B (Priya Natarajan)", "salesman.b@kaverifoods.in", User.Role.SALESMAN, False),
            ("salesman_3", "Salesman 3 (Senthil Kumar — Madurai)", "salesman.3@kaverifoods.in", User.Role.SALESMAN, False),
            ("salesman_4", "Salesman 4 (Deepak Venkatesh — Coimbatore)", "salesman.4@kaverifoods.in", User.Role.SALESMAN, False),
            ("salesman_5", "Salesman 5 (Anitha B — Trichy)", "salesman.5@kaverifoods.in", User.Role.SALESMAN, False),
            ("salesman_6", "Salesman 6 (Ramesh Babu — Salem)", "salesman.6@kaverifoods.in", User.Role.SALESMAN, False),
            ("salesman_7", "Salesman 7 (Lakshmi N — Thanjavur)", "salesman.7@kaverifoods.in", User.Role.SALESMAN, False),
            ("salesman_8", "Salesman 8 (Vijay Anand — Erode)", "salesman.8@kaverifoods.in", User.Role.SALESMAN, False),
            ("salesman_9", "Salesman 9 (Meenakshi S — Tirunelveli)", "salesman.9@kaverifoods.in", User.Role.SALESMAN, False),
            ("salesman_10", "Salesman 10 (Arun Prakash — Vellore)", "salesman.10@kaverifoods.in", User.Role.SALESMAN, False),
            ("supervisor", "Production Supervisor (Murugan)", "supervisor@kaverifoods.in", User.Role.PRODUCTION_SUPERVISOR, False),
            ("owner", "Owner / Accountant (Sundaram)", "owner@kaverifoods.in", User.Role.OWNER, False),
        ]
        users = {}
        for username, full_name, email, role, is_super in role_users:
            user, created = User.objects.get_or_create(
                username=username,
                defaults={"full_name": full_name, "email": email, "role": role, "is_staff": is_super, "is_superuser": is_super},
            )
            if created:
                user.set_password(default_password)
                user.save()
            users[username] = user

        # UOMs
        uoms = {}
        uom_defs = [
            ("kg", "Kilogram", UnitOfMeasure.Category.WEIGHT, "kg", Decimal("1.000000")),
            ("g", "Gram", UnitOfMeasure.Category.WEIGHT, "kg", Decimal("0.001000")),
            ("litre", "Litre", UnitOfMeasure.Category.VOLUME, "litre", Decimal("1.000000")),
            ("ml", "Millilitre", UnitOfMeasure.Category.VOLUME, "litre", Decimal("0.001000")),
            ("piece", "Piece", UnitOfMeasure.Category.COUNT, "piece", Decimal("1.000000")),
            ("packet", "Packet", UnitOfMeasure.Category.COUNT, "packet", Decimal("1.000000")),
            ("carton", "Carton", UnitOfMeasure.Category.COUNT, "carton", Decimal("1.000000")),
        ]
        for code, name, cat, base, mult in uom_defs:
            uom, _ = UnitOfMeasure.objects.get_or_create(
                code=code, defaults={"name": name, "category": cat, "base_unit_code": base, "multiplier_to_base": mult}
            )
            uoms[code] = uom

        # GST Slab
        gst_5, _ = GSTTaxSlab.objects.get_or_create(
            hsn_code="19059090", defaults={"name": "Savory Snacks 5% GST", "rate_pct": Decimal("5.00")}
        )

        # Products (Raw Materials, Packaging, Finished Good)
        product_defs = [
            ("RM-FLOUR", "Flour", Product.ItemType.RAW_MATERIAL, "Bulk", uoms["kg"], None, Decimal("0.00"), Decimal("42.00"), Decimal("25.000"), ""),
            ("RM-OIL", "Cooking oil", Product.ItemType.RAW_MATERIAL, "Bulk", uoms["litre"], None, Decimal("0.00"), Decimal("140.00"), Decimal("10.000"), ""),
            ("RM-SPICE", "Salt and spice mix", Product.ItemType.RAW_MATERIAL, "Bulk", uoms["kg"], None, Decimal("0.00"), Decimal("200.00"), Decimal("2.000"), ""),
            ("PK-POUCH", "200 g pouch", Product.ItemType.PACKAGING, "200 g", uoms["piece"], None, Decimal("0.00"), Decimal("2.50"), Decimal("100.000"), ""),
            ("PK-CARTON", "Cartons", Product.ItemType.PACKAGING, "20-pack master", uoms["piece"], None, Decimal("0.00"), Decimal("15.00"), Decimal("10.000"), ""),
            (
                "FG-MURUKKU-200G",
                "Murukku 200 g",
                Product.ItemType.FINISHED_GOOD,
                "200 g",
                uoms["packet"],
                gst_5,
                Decimal("50.00"),
                Decimal("30.00"),
                Decimal("40.000"),
                "/src/assets/images/product_murukku_pack_1795493213195.jpg",
            ),
        ]
        products = {}
        for sku, name, itype, psize, uom, slab, sprice, scost, reorder, img in product_defs:
            prod, _ = Product.objects.get_or_create(
                sku=sku,
                defaults={
                    "name": name,
                    "item_type": itype,
                    "pack_size": psize,
                    "uom": uom,
                    "gst_slab": slab,
                    "selling_price": sprice,
                    "standard_cost": scost,
                    "reorder_level": reorder,
                    "image_url": img,
                },
            )
            products[sku] = prod

        # Price List for Murukku 200 g
        PriceList.objects.get_or_create(
            product=products["FG-MURUKKU-200G"],
            customer_type=PriceList.CustomerType.ALL,
            effective_from=date(2026, 4, 1),
            defaults={"unit_price": Decimal("50.00"), "is_active": True},
        )

        # Customers & Supplier
        retailer_a, _ = Customer.objects.get_or_create(
            code="CUST-RET-A",
            defaults={
                "name": "Retailer A",
                "customer_type": Customer.CustomerType.RETAILER,
                "gstin": "33AABCR1234A1Z9",
                "state": "Tamil Nadu",
                "state_code": "33",
                "city": "Chennai",
                "address": "42 T. Nagar High Road, Chennai",
            },
        )
        distributor_b, _ = Customer.objects.get_or_create(
            code="CUST-DIST-B",
            defaults={
                "name": "Distributor B",
                "customer_type": Customer.CustomerType.DISTRIBUTOR,
                "gstin": "29AABCD5678B1Z2",
                "state": "Karnataka",
                "state_code": "29",
                "city": "Bengaluru",
                "address": "18 APMC Yard, Yeshwanthpur, Bengaluru",
            },
        )
        supplier, _ = Supplier.objects.get_or_create(
            code="SUP-CAUVERY-MILLS",
            defaults={
                "name": "Cauvery Agro Mills",
                "gstin": "33AAACC9988K1Z1",
                "state": "Tamil Nadu",
                "state_code": "33",
                "city": "Erode",
            },
        )

        # Opening Stock (only if product has no ledger entries yet)
        opening_entries = [
            (products["RM-FLOUR"], Decimal("100.000"), Decimal("42.0000"), "OPEN-FLOUR"),
            (products["RM-OIL"], Decimal("30.000"), Decimal("140.0000"), "OPEN-OIL"),
            (products["RM-SPICE"], Decimal("5.000"), Decimal("200.0000"), "OPEN-SPICE"),
            (products["PK-POUCH"], Decimal("500.000"), Decimal("2.5000"), "OPEN-POUCH"),
            (products["PK-CARTON"], Decimal("30.000"), Decimal("15.0000"), "OPEN-CARTON"),
            (products["FG-MURUKKU-200G"], Decimal("50.000"), Decimal("30.0000"), "OPEN-MURUKKU"),
        ]
        for prod, qty, cost, ref in opening_entries:
            if not StockLedger.objects.filter(product=prod).exists():
                apply_stock_movement(
                    product=prod,
                    movement_type=StockLedger.MovementType.OPENING,
                    quantity_delta=qty,
                    unit_cost=cost,
                    reference_type="OpeningStock",
                    reference_id=prod.id,
                    reference_number=ref,
                    user=users["admin"],
                    notes="Mandatory benchmark opening balance",
                )

        # BOM v1.0 for Murukku 200 g
        if not BOM.objects.filter(finished_product=products["FG-MURUKKU-200G"]).exists():
            create_bom(
                finished_product=products["FG-MURUKKU-200G"],
                version_label="v1.0",
                batch_size=Decimal("1.000"),
                expected_output_qty=Decimal("200.000"),
                output_uom=uoms["packet"],
                variance_tolerance_pct=Decimal("3.00"),
                notes="Standard Murukku 200 g batch formula (200 packets / batch)",
                user=users["supervisor"],
                items_data=[
                    {"material": products["RM-FLOUR"], "material_role": BOMItem.MaterialRole.RAW_MATERIAL, "standard_qty": Decimal("40.000"), "uom": uoms["kg"]},
                    {"material": products["RM-OIL"], "material_role": BOMItem.MaterialRole.RAW_MATERIAL, "standard_qty": Decimal("10.000"), "uom": uoms["litre"]},
                    {"material": products["RM-SPICE"], "material_role": BOMItem.MaterialRole.RAW_MATERIAL, "standard_qty": Decimal("1.200"), "uom": uoms["kg"]},
                    {"material": products["PK-POUCH"], "material_role": BOMItem.MaterialRole.PACKAGING, "standard_qty": Decimal("200.000"), "uom": uoms["piece"]},
                    {"material": products["PK-CARTON"], "material_role": BOMItem.MaterialRole.PACKAGING, "standard_qty": Decimal("10.000"), "uom": uoms["piece"]},
                ],
            )

        record_audit_log(
            user=users["admin"],
            action="BENCHMARK_MASTER_SEEDED",
            entity_type="System",
            entity_ref="BENCHMARK",
            new_values={"products": list(products.keys())},
        )
        return {
            "users": users,
            "uoms": uoms,
            "products": products,
            "retailer_a": retailer_a,
            "distributor_b": distributor_b,
            "supplier": supplier,
        }


def execute_benchmark_workflow(default_password: str = "Kaveri@2026") -> dict:
    """Reset to clean benchmark opening state and execute all 11 mandatory operations end-to-end."""
    ctx = seed_benchmark_master_data(default_password=default_password, reset_transactions=True)
    users = ctx["users"]
    uoms = ctx["uoms"]
    products = ctx["products"]
    today = date.today()

    # 1. Purchase 60 kg flour at ₹45/kg
    po = create_purchase_order(
        supplier=ctx["supplier"],
        order_date=today,
        notes="Benchmark Op 1: 60 kg flour @ ₹45/kg",
        receive_immediately=True,
        user=users["admin"],
        items_data=[
            {
                "product": products["RM-FLOUR"],
                "quantity_ordered": Decimal("60.000"),
                "uom": uoms["kg"],
                "unit_price": Decimal("45.0000"),
            }
        ],
    )

    # 2, 3, 4. Start production run, issue 40 kg flour, 10.5 L oil, 1.2 kg spice mix; record 188 good packets, 6 damaged pouches, 9 cartons
    bom = BOM.objects.get(finished_product=products["FG-MURUKKU-200G"], is_active=True)
    run = create_production_run(
        bom=bom,
        run_date=today,
        planned_batches=Decimal("1.000"),
        notes="Benchmark Op 2-4: Production batch #1",
        user=users["supervisor"],
    )
    run = post_production_run(
        run_id=run.id,
        actual_good_output=Decimal("188.000"),
        damaged_packaging_qty=Decimal("6.000"),
        cartons_used=Decimal("9.000"),
        consumptions_data=[
            {"material": products["RM-FLOUR"], "actual_qty": Decimal("40.000"), "uom": uoms["kg"]},
            {"material": products["RM-OIL"], "actual_qty": Decimal("10.500"), "uom": uoms["litre"]},
            {"material": products["RM-SPICE"], "actual_qty": Decimal("1.200"), "uom": uoms["kg"]},
        ],
        user=users["supervisor"],
    )

    # 5. Salesman A orders 150 packets for Retailer A in Tamil Nadu
    order_a = create_sales_order(
        customer=ctx["retailer_a"],
        salesman=users["salesman_a"],
        order_date=today,
        notes="Benchmark Op 5: 150 packets for Retailer A (TN)",
        items_data=[{"product": products["FG-MURUKKU-200G"], "quantity": Decimal("150.000"), "uom": uoms["packet"]}],
    )

    # 6. Admin approves, invoices, and dispatches the order
    approve_sales_order(order_id=order_a.id, user=users["admin"])
    invoice_a = generate_invoice_from_order(order_id=order_a.id, invoice_date=today, user=users["admin"])
    dispatch_sales_order(order_id=order_a.id, user=users["admin"])

    # 7 & 8. Salesman B orders 120 packets for Distributor B in Karnataka; verify insufficient stock of 32 packets
    order_b = create_sales_order(
        customer=ctx["distributor_b"],
        salesman=users["salesman_b"],
        order_date=today,
        notes="Benchmark Op 7: 120 packets for Distributor B (KA)",
        items_data=[{"product": products["FG-MURUKKU-200G"], "quantity": Decimal("120.000"), "uom": uoms["packet"]}],
    )
    shortage_qty = Decimal("0.000")
    try:
        approve_sales_order(order_id=order_b.id, user=users["admin"])
    except Exception as exc:
        detail = getattr(exc, "detail", {})
        if isinstance(detail, dict) and detail.get("shortages"):
            shortage_qty = Decimal(detail["shortages"][0]["shortage_qty"])

    # 9. Record ₹4,000 payment from Retailer A
    receipt = record_payment(
        invoice_id=invoice_a.id,
        payment_date=today,
        amount=Decimal("4000.00"),
        payment_mode="NEFT",
        reference_no="NEFT-RETA-001",
        notes="Benchmark Op 9: Partial payment ₹4,000",
        user=users["admin"],
    )
    invoice_a.refresh_from_db()

    # 10. Add ₹1,200 labour and ₹600 gas/power expenses
    cost_sheet = upsert_cost_sheet_for_run(
        run=run,
        labour_cost=Decimal("1200.00"),
        utility_cost=Decimal("600.00"),
        user=users["supervisor"],
    )

    # Collect verified balances & KPIs
    bal = {
        sku: StockBalance.objects.get(product=prod).quantity_on_hand
        for sku, prod in products.items()
    }
    oil_cons = run.consumptions.get(material=products["RM-OIL"])

    return {
        "po_number": po.po_number,
        "run_number": run.run_number,
        "invoice_number": invoice_a.invoice_number,
        "receipt_number": receipt.receipt_number,
        "validations": {
            "flour_closing_kg": str(bal["RM-FLOUR"]),
            "oil_closing_litres": str(bal["RM-OIL"]),
            "pouches_closing_pieces": str(bal["PK-POUCH"]),
            "cartons_closing_pieces": str(bal["PK-CARTON"]),
            "fg_after_dispatch_packets": str(bal["FG-MURUKKU-200G"]),
            "yield_variance_pct": str(run.yield_variance_pct),
            "oil_consumption_variance_pct": str(oil_cons.variance_pct),
            "retailer_a_taxable": str(invoice_a.taxable_amount),
            "retailer_a_cgst": str(invoice_a.cgst_amount),
            "retailer_a_sgst": str(invoice_a.sgst_amount),
            "retailer_a_total": str(invoice_a.grand_total),
            "retailer_a_outstanding": str(invoice_a.outstanding_amount),
            "distributor_b_shortage": str(shortage_qty),
            "total_production_cost": str(cost_sheet.total_production_cost),
            "cost_per_good_packet": str(cost_sheet.cost_per_good_packet),
        },
    }


class Command(BaseCommand):
    help = "Seeds the mandatory South Indian food manufacturing benchmark scenario and optionally runs all 11 operations."

    def add_arguments(self, parser):
        parser.add_argument("--execute-workflow", action="store_true", help="Also execute all 11 benchmark operations.")
        parser.add_argument("--default-password", type=str, default="Kaveri@2026", help="Password for seeded role users.")

    def handle(self, *args, **options):
        if options["execute_workflow"]:
            res = execute_benchmark_workflow(default_password=options["default_password"])
            self.stdout.write(self.style.SUCCESS(f"Benchmark workflow executed: {res['validations']}"))
        else:
            seed_benchmark_master_data(default_password=options["default_password"])
            self.stdout.write(self.style.SUCCESS("Benchmark master data & opening balances seeded successfully."))
