from rest_framework import status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdminOrOwner, IsAdminRole
from apps.audit.management.commands.seed_benchmark import execute_benchmark_workflow, seed_benchmark_master_data
from .models import AuditLog
from .serializers import AuditLogSerializer


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AuditLog.objects.all()
    serializer_class = AuditLogSerializer
    permission_classes = [IsAdminOrOwner]
    filterset_fields = ["entity_type", "action", "username", "user_role"]
    search_fields = ["entity_ref", "action", "username", "entity_type"]
    ordering_fields = ["created_at", "id"]


class BenchmarkSeedView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request):
        mode = request.data.get("mode", "seed_only")
        if mode == "execute_all":
            result = execute_benchmark_workflow()
            return Response(result, status=status.HTTP_200_OK)
        seed_benchmark_master_data(reset_transactions=bool(request.data.get("reset", False)))
        return Response({"detail": "Benchmark master data & opening stock seeded."}, status=status.HTTP_200_OK)
