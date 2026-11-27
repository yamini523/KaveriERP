from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import AuditLogViewSet, BenchmarkSeedView

router = DefaultRouter()
router.register("logs", AuditLogViewSet, basename="audit-log")

urlpatterns = [
    path("benchmark/run/", BenchmarkSeedView.as_view(), name="benchmark-run"),
    path("", include(router.urls)),
]
