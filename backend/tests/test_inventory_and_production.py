from datetime import date
from decimal import Decimal
from django.test import TestCase
from rest_framework.exceptions import ValidationError

from apps.audit.management.commands.seed_benchmark import seed_benchmark_master_data
from apps.inventory.models import StockLedger
from apps.inventory.services import apply_stock_movement, convert_quantity
from apps.production.models import BOM
from apps.production.services import create_production_run, post_production_run
from apps.products.models import Product, UnitOfMeasure


class InventoryAndProductionTests(TestCase):
    def setUp(self):
        self.ctx = seed_benchmark_master_data(default_password="TestPassword123")

    def test_unit_conversion_and_incompatible_units_blocked(self):
        kg = UnitOfMeasure.objects.get(code="kg")
        g = UnitOfMeasure.objects.get(code="g")
        litre = UnitOfMeasure.objects.get(code="litre")
        packet = UnitOfMeasure.objects.get(code="packet")
        carton = UnitOfMeasure.objects.get(code="carton")
        murukku = self.ctx["products"]["FG-MURUKKU-200G"]

        self.assertEqual(convert_quantity(Decimal("500"), g, kg), Decimal("0.500"))
        self.assertEqual(convert_quantity(Decimal("1.2"), kg, g), Decimal("1200.000"))
        self.assertEqual(convert_quantity(Decimal("2"), carton, packet, product=murukku), Decimal("40.000"))
        self.assertEqual(convert_quantity(Decimal("40"), packet, carton, product=murukku), Decimal("2.000"))

        with self.assertRaises(ValidationError):
            convert_quantity(Decimal("10"), kg, litre)

    def test_negative_stock_blocked_unless_controlled_adjustment(self):
        flour = Product.objects.get(sku="RM-FLOUR")
        with self.assertRaises(ValidationError):
            apply_stock_movement(
                product=flour,
                movement_type=StockLedger.MovementType.PRODUCTION_ISSUE,
                quantity_delta=Decimal("-500.000"),
                reference_type="Test",
                reference_id=1,
                reference_number="TEST-NEG",
            )

    def test_duplicate_production_posting_blocked(self):
        bom = BOM.objects.get(finished_product=self.ctx["products"]["FG-MURUKKU-200G"], is_active=True)
        run = create_production_run(bom=bom, run_date=date.today(), planned_batches=Decimal("1.000"))
        post_production_run(
            run_id=run.id,
            actual_good_output=Decimal("188.000"),
            damaged_packaging_qty=Decimal("6.000"),
            cartons_used=Decimal("9.000"),
            user=self.ctx["users"]["supervisor"],
        )
        with self.assertRaises(ValidationError):
            post_production_run(
                run_id=run.id,
                actual_good_output=Decimal("188.000"),
                user=self.ctx["users"]["supervisor"],
            )
