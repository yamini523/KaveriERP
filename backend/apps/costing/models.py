from decimal import Decimal
from django.conf import settings
from django.db import models
from apps.production.models import ProductionRun


class ProductionCostSheet(models.Model):
    production_run = models.OneToOneField(ProductionRun, on_delete=models.CASCADE, related_name="cost_sheet")
    raw_material_cost = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    packaging_cost = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    damaged_packaging_cost = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    labour_cost = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    utility_cost = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    total_production_cost = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    good_output_qty = models.DecimalField(max_digits=12, decimal_places=3, default=Decimal("0.000"))
    cost_per_good_packet = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0.0000"))
    selling_price_per_packet = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    estimated_gross_margin_per_packet = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0.0000"))
    estimated_gross_margin_pct = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("0.00"))
    methodology_notes = models.TextField(blank=True, default="")
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="updated_cost_sheets"
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "costing_cost_sheet"
        ordering = ["-production_run__run_date", "-id"]

    def __str__(self):
        return f"CostSheet {self.production_run.run_number}: ₹{self.cost_per_good_packet}/pkt"
