from django.db import models


class Customer(models.Model):
    class CustomerType(models.TextChoices):
        RETAILER = "RETAILER", "Retailer"
        DISTRIBUTOR = "DISTRIBUTOR", "Distributor"

    code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=200)
    customer_type = models.CharField(max_length=20, choices=CustomerType.choices, default=CustomerType.RETAILER)
    gstin = models.CharField(max_length=20, blank=True, default="")
    state = models.CharField(max_length=100)
    state_code = models.CharField(max_length=10, blank=True, default="")
    city = models.CharField(max_length=100, blank=True, default="")
    address = models.TextField(blank=True, default="")
    phone = models.CharField(max_length=30, blank=True, default="")
    email = models.EmailField(blank=True, default="")
    credit_limit = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "customers_customer"
        ordering = ["name"]

    def __str__(self):
        return f"{self.code} - {self.name} ({self.state})"
