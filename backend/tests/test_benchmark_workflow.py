from decimal import Decimal
from django.test import TestCase
from apps.audit.management.commands.seed_benchmark import execute_benchmark_workflow
from apps.inventory.models import StockBalance
from apps.inventory.services import reconcile_balance_from_ledger
from apps.products.models import Product


class MandatoryBenchmarkWorkflowTest(TestCase):
    def test_complete_11_step_benchmark_scenario(self):
        result = execute_benchmark_workflow(default_password="TestPassword123")
        v = result["validations"]

        self.assertEqual(Decimal(v["flour_closing_kg"]), Decimal("120.000"))
        self.assertEqual(Decimal(v["oil_closing_litres"]), Decimal("19.500"))
        self.assertEqual(Decimal(v["pouches_closing_pieces"]), Decimal("306.000"))
        self.assertEqual(Decimal(v["cartons_closing_pieces"]), Decimal("21.000"))
        self.assertEqual(Decimal(v["fg_after_dispatch_packets"]), Decimal("88.000"))

        self.assertEqual(Decimal(v["yield_variance_pct"]), Decimal("-6.00"))
        self.assertEqual(Decimal(v["oil_consumption_variance_pct"]), Decimal("5.00"))

        self.assertEqual(Decimal(v["retailer_a_taxable"]), Decimal("7500.00"))
        self.assertEqual(Decimal(v["retailer_a_cgst"]), Decimal("187.50"))
        self.assertEqual(Decimal(v["retailer_a_sgst"]), Decimal("187.50"))
        self.assertEqual(Decimal(v["retailer_a_total"]), Decimal("7875.00"))
        self.assertEqual(Decimal(v["retailer_a_outstanding"]), Decimal("3875.00"))
        self.assertEqual(Decimal(v["distributor_b_shortage"]), Decimal("32.000"))

        self.assertEqual(Decimal(v["total_production_cost"]), Decimal("5855.00"))
        self.assertEqual(Decimal(v["cost_per_good_packet"]), Decimal("31.1436"))

        # Verify weighted average cost of flour after purchase: (4200 + 2700) / 160 = 43.1250
        flour = Product.objects.get(sku="RM-FLOUR")
        flour_bal = StockBalance.objects.get(product=flour)
        self.assertEqual(flour_bal.weighted_avg_cost, Decimal("43.1250"))

        # Verify all stock balances match SUM(StockLedger)
        for prod in Product.objects.all():
            bal = StockBalance.objects.get(product=prod)
            self.assertEqual(bal.quantity_on_hand, reconcile_balance_from_ledger(prod))
