from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import PaymentReceiptViewSet

router = DefaultRouter()
router.register("receipts", PaymentReceiptViewSet, basename="payment-receipt")

urlpatterns = [path("", include(router.urls))]
