from decimal import Decimal
from django.conf import settings
from django.db import models
from apps.products.models import Product, UnitOfMeasure


class BOM(models.Model):
    finished_product = models.ForeignKey(
        Product,
        on_delete=models.PROTECT,
        limit_choices_to={"item_type": Product.ItemType.FINISHED_GOOD},
        related_name="boms",
    )
    version_number = models.PositiveIntegerField(default=1)
    version_label = models.CharField(max_length=60, default="v1.0")
    batch_size = models.DecimalField(max_digits=10, decimal_places=3, default=Decimal("1.000"))
    expected_output_qty = models.DecimalField(max_digits=12, decimal_places=3)
    output_uom = models.ForeignKey(UnitOfMeasure, on_delete=models.PROTECT, related_name="bom_outputs")
    variance_tolerance_pct = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("3.00"))
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, related_name="created_boms"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "production_bom"
        unique_together = [("finished_product", "version_number")]
        ordering = ["finished_product__name", "-version_number"]

    def __str__(self):
        return f"{self.finished_product.name} ({self.version_label})"


class BOMItem(models.Model):
    class MaterialRole(models.TextChoices):
        RAW_MATERIAL = "RAW_MATERIAL", "Raw Material"
        PACKAGING = "PACKAGING", "Packaging Material"

    bom = models.ForeignKey(BOM, on_delete=models.CASCADE, related_name="items")
    material = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="bom_usages")
    material_role = models.CharField(max_length=20, choices=MaterialRole.choices)
    standard_qty = models.DecimalField(max_digits=12, decimal_places=3)
    uom = models.ForeignKey(UnitOfMeasure, on_delete=models.PROTECT)

    class Meta:
        db_table = "production_bom_item"
        ordering = ["material_role", "id"]

    def __str__(self):
        return f"{self.bom.version_label} | {self.material.name}: {self.standard_qty} {self.uom.code}"


class ProductionRun(models.Model):
    class Status(models.TextChoices):
        PLANNED = "PLANNED", "Planned"
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        POSTED = "POSTED", "Posted"

    run_number = models.CharField(max_length=40, unique=True)
    bom = models.ForeignKey(BOM, on_delete=models.PROTECT, related_name="production_runs")
    finished_product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="production_runs")
    run_date = models.DateField()
    planned_batches = models.DecimalField(max_digits=10, decimal_places=3, default=Decimal("1.000"))
    expected_output_qty = models.DecimalField(max_digits=12, decimal_places=3)
    actual_good_output = models.DecimalField(max_digits=12, decimal_places=3, default=Decimal("0.000"))
    damaged_packaging_qty = models.DecimalField(max_digits=12, decimal_places=3, default=Decimal("0.000"))
    cartons_used = models.DecimalField(max_digits=12, decimal_places=3, default=Decimal("0.000"))
    yield_variance_pct = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("0.00"))
    wastage_pct = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("0.00"))
    is_variance_flagged = models.BooleanField(default=False)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PLANNED, db_index=True)
    notes = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, related_name="created_runs"
    )
    posted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="posted_runs"
    )
    posted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "production_run"
        ordering = ["-run_date", "-id"]

    def __str__(self):
        return f"{self.run_number} | {self.finished_product.name} ({self.status})"


class MaterialConsumption(models.Model):
    production_run = models.ForeignKey(ProductionRun, on_delete=models.CASCADE, related_name="consumptions")
    material = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="consumptions")
    material_role = models.CharField(max_length=20, choices=BOMItem.MaterialRole.choices)
    planned_qty = models.DecimalField(max_digits=12, decimal_places=3)
    actual_qty = models.DecimalField(max_digits=12, decimal_places=3)
    uom = models.ForeignKey(UnitOfMeasure, on_delete=models.PROTECT)
    variance_qty = models.DecimalField(max_digits=12, decimal_places=3, default=Decimal("0.000"))
    variance_pct = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("0.00"))
    is_variance_flagged = models.BooleanField(default=False)
    unit_cost_at_issue = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0.0000"))
    total_cost = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))

    class Meta:
        db_table = "production_material_consumption"
        ordering = ["material_role", "id"]

    def __str__(self):
        return f"{self.production_run.run_number} | {self.material.name}: {self.actual_qty}/{self.planned_qty}"
