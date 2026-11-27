from decimal import Decimal
from django.conf import settings
from django.db import models
from apps.products.models import Product


class StockBalance(models.Model):
    product = models.OneToOneField(Product, on_delete=models.CASCADE, related_name="stock_balance")
    quantity_on_hand = models.DecimalField(max_digits=14, decimal_places=3, default=Decimal("0.000"))
    weighted_avg_cost = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0.0000"))
    total_value = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "inventory_stock_balance"
        ordering = ["product__item_type", "product__name"]

    def __str__(self):
        return f"{self.product.name}: {self.quantity_on_hand} {self.product.uom.code} @ ₹{self.weighted_avg_cost}"


class StockLedger(models.Model):
    class MovementType(models.TextChoices):
        OPENING = "OPENING", "Opening Stock"
        PURCHASE_RECEIPT = "PURCHASE_RECEIPT", "Purchase Receipt"
        PRODUCTION_ISSUE = "PRODUCTION_ISSUE", "Production Issue"
        PRODUCTION_OUTPUT = "PRODUCTION_OUTPUT", "Production Output"
        PACKAGING_WASTAGE = "PACKAGING_WASTAGE", "Packaging Wastage"
        SALES_DISPATCH = "SALES_DISPATCH", "Sales Dispatch"
        SALES_RETURN = "SALES_RETURN", "Sales Return"
        CONTROLLED_ADJUSTMENT = "CONTROLLED_ADJUSTMENT", "Controlled Adjustment"

    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="ledger_entries")
    movement_type = models.CharField(max_length=32, choices=MovementType.choices, db_index=True)
    quantity_delta = models.DecimalField(max_digits=14, decimal_places=3)
    unit_cost = models.DecimalField(max_digits=14, decimal_places=4)
    total_cost = models.DecimalField(max_digits=16, decimal_places=2)
    balance_after = models.DecimalField(max_digits=14, decimal_places=3)
    avg_cost_after = models.DecimalField(max_digits=14, decimal_places=4)
    reference_type = models.CharField(max_length=60, db_index=True)
    reference_id = models.BigIntegerField(null=True, blank=True)
    reference_number = models.CharField(max_length=80, db_index=True)
    notes = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="stock_movements",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "inventory_stock_ledger"
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.movement_type} | {self.product.name} | {self.quantity_delta} | Bal: {self.balance_after}"
