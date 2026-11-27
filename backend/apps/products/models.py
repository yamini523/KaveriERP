from decimal import Decimal
from django.db import models


class UnitOfMeasure(models.Model):
    class Category(models.TextChoices):
        WEIGHT = "WEIGHT", "Weight (kg / g)"
        VOLUME = "VOLUME", "Volume (litre / ml)"
        COUNT = "COUNT", "Count (piece / packet / carton)"

    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=60)
    category = models.CharField(max_length=16, choices=Category.choices)
    base_unit_code = models.CharField(max_length=20)
    multiplier_to_base = models.DecimalField(max_digits=12, decimal_places=6, default=Decimal("1.000000"))

    class Meta:
        db_table = "products_uom"
        ordering = ["category", "code"]

    def __str__(self):
        return f"{self.name} ({self.code})"


class GSTTaxSlab(models.Model):
    name = models.CharField(max_length=80)
    hsn_code = models.CharField(max_length=20)
    rate_pct = models.DecimalField(max_digits=5, decimal_places=2)

    class Meta:
        db_table = "products_gst_slab"
        ordering = ["rate_pct", "hsn_code"]

    def __str__(self):
        return f"{self.name} (HSN {self.hsn_code} - {self.rate_pct}%)"


class Product(models.Model):
    class ItemType(models.TextChoices):
        RAW_MATERIAL = "RAW_MATERIAL", "Raw Material"
        PACKAGING = "PACKAGING", "Packaging Material"
        FINISHED_GOOD = "FINISHED_GOOD", "Finished Good"

    sku = models.CharField(max_length=40, unique=True)
    name = models.CharField(max_length=200)
    item_type = models.CharField(max_length=24, choices=ItemType.choices, db_index=True)
    pack_size = models.CharField(max_length=50, blank=True, default="")
    uom = models.ForeignKey(UnitOfMeasure, on_delete=models.PROTECT, related_name="products")
    gst_slab = models.ForeignKey(GSTTaxSlab, on_delete=models.PROTECT, null=True, blank=True, related_name="products")
    selling_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    standard_cost = models.DecimalField(max_digits=12, decimal_places=4, default=Decimal("0.0000"))
    reorder_level = models.DecimalField(max_digits=12, decimal_places=3, default=Decimal("0.000"))
    packets_per_carton = models.PositiveIntegerField(default=20)
    image_url = models.CharField(max_length=300, blank=True, default="")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "products_product"
        ordering = ["item_type", "name"]

    def __str__(self):
        return f"{self.sku} - {self.name}"


class PriceList(models.Model):
    class CustomerType(models.TextChoices):
        ALL = "ALL", "All Customers"
        RETAILER = "RETAILER", "Retailer"
        DISTRIBUTOR = "DISTRIBUTOR", "Distributor"

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="price_lists")
    customer_type = models.CharField(max_length=20, choices=CustomerType.choices, default=CustomerType.ALL)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    effective_from = models.DateField()
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "products_price_list"
        ordering = ["-effective_from", "-id"]

    def __str__(self):
        return f"{self.product.name} ({self.customer_type}): ₹{self.unit_price} from {self.effective_from}"
