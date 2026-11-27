from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    class Role(models.TextChoices):
        SALESMAN = "SALESMAN", "Salesman"
        ADMIN = "ADMIN", "Admin"
        PRODUCTION_SUPERVISOR = "PRODUCTION_SUPERVISOR", "Production Supervisor"
        OWNER = "OWNER", "Owner / Accountant"

    full_name = models.CharField(max_length=150)
    role = models.CharField(max_length=32, choices=Role.choices, default=Role.SALESMAN)

    class Meta:
        db_table = "accounts_user"
        ordering = ["id"]

    def __str__(self):
        return f"{self.username} ({self.get_role_display()})"
