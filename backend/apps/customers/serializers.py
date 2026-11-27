from rest_framework import serializers
from .models import Customer


class CustomerSerializer(serializers.ModelSerializer):
    customer_type_display = serializers.CharField(source="get_customer_type_display", read_only=True)

    class Meta:
        model = Customer
        fields = [
            "id",
            "code",
            "name",
            "customer_type",
            "customer_type_display",
            "gstin",
            "state",
            "state_code",
            "city",
            "address",
            "phone",
            "email",
            "credit_limit",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]
