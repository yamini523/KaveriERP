from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import transaction
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.audit.services import record_audit_log
from .permissions import IsAdminOrOwner, IsAdminRole
from .serializers import (
    CustomTokenObtainPairSerializer,
    InitialSetupSerializer,
    UserCreateSerializer,
    UserSerializer,
)

User = get_user_model()


class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


class CustomTokenRefreshView(TokenRefreshView):
    pass


class SetupStatusView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        has_users = User.objects.exists()
        return Response({"needs_setup": not has_users, "user_count": User.objects.count()})


class InitialSetupView(APIView):
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        if User.objects.exists():
            return Response(
                {"detail": "Initial setup has already been completed. Please sign in."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = InitialSetupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        admin_user = User.objects.create_superuser(
            username=data["username"],
            email=data.get("email", ""),
            password=data["password"],
            full_name=data["full_name"],
            role=User.Role.ADMIN,
        )
        record_audit_log(
            user=admin_user,
            action="INITIAL_ADMIN_CREATED",
            entity_type="User",
            entity_id=admin_user.id,
            entity_ref=admin_user.username,
            new_values={"username": admin_user.username, "role": admin_user.role},
        )
        if data.get("seed_benchmark"):
            call_command("seed_benchmark", default_password=data["password"])

        return Response(
            {
                "detail": "Admin account initialized successfully.",
                "user": UserSerializer(admin_user).data,
                "benchmark_seeded": bool(data.get("seed_benchmark")),
            },
            status=status.HTTP_201_CREATED,
        )


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all().order_by("id")
    filterset_fields = ["role", "is_active"]
    search_fields = ["username", "full_name", "email"]

    def get_serializer_class(self):
        if self.action == "create":
            return UserCreateSerializer
        return UserSerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsAdminOrOwner()]
        return [IsAdminRole()]

    def perform_create(self, serializer):
        user = serializer.save()
        record_audit_log(
            user=self.request.user,
            action="USER_CREATED",
            entity_type="User",
            entity_id=user.id,
            entity_ref=user.username,
            new_values={"username": user.username, "role": user.role},
        )
