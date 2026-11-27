from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import GSTTaxSlabViewSet, PriceListViewSet, ProductViewSet, UnitOfMeasureViewSet

router = DefaultRouter()
router.register("uoms", UnitOfMeasureViewSet, basename="uom")
router.register("gst-slabs", GSTTaxSlabViewSet, basename="gst-slab")
router.register("price-lists", PriceListViewSet, basename="price-list")
router.register("", ProductViewSet, basename="product")

urlpatterns = [path("", include(router.urls))]
