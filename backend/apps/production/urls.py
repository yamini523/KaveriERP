from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import BOMViewSet, ProductionRunViewSet

router = DefaultRouter()
router.register("boms", BOMViewSet, basename="bom")
router.register("runs", ProductionRunViewSet, basename="production-run")

urlpatterns = [path("", include(router.urls))]
