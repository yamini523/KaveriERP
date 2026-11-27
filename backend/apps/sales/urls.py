from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import SalesOrderViewSet

router = DefaultRouter()
router.register("orders", SalesOrderViewSet, basename="sales-order")

urlpatterns = [path("", include(router.urls))]
