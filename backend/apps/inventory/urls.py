from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import StockBalanceViewSet, StockLedgerViewSet

router = DefaultRouter()
router.register("balances", StockBalanceViewSet, basename="stock-balance")
router.register("ledger", StockLedgerViewSet, basename="stock-ledger")

urlpatterns = [path("", include(router.urls))]
