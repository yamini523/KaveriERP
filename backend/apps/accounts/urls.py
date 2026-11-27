from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CustomTokenObtainPairView,
    CustomTokenRefreshView,
    InitialSetupView,
    MeView,
    SetupStatusView,
    UserViewSet,
)

router = DefaultRouter()
router.register("users", UserViewSet, basename="user")

urlpatterns = [
    path("login/", CustomTokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("refresh/", CustomTokenRefreshView.as_view(), name="token_refresh"),
    path("setup-status/", SetupStatusView.as_view(), name="setup_status"),
    path("setup/", InitialSetupView.as_view(), name="initial_setup"),
    path("me/", MeView.as_view(), name="auth_me"),
    path("", include(router.urls)),
]
