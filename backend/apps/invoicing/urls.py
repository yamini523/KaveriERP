from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import CreditNoteViewSet, TaxInvoiceViewSet

router = DefaultRouter()
router.register("invoices", TaxInvoiceViewSet, basename="tax-invoice")
router.register("credit-notes", CreditNoteViewSet, basename="credit-note")

urlpatterns = [path("", include(router.urls))]
