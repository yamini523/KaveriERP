from decimal import Decimal
from django.db.models import Count, F, Sum
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.audit.models import AuditLog
from apps.costing.models import ProductionCostSheet
from apps.inventory.models import StockBalance
from apps.inventory.services import q2
from apps.invoicing.models import TaxInvoice
from apps.production.models import ProductionRun
from apps.products.models import Product
from apps.sales.models import SalesOrder


class DashboardSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        role = user.role

        # Common stock summary
        fg_qty = (
            StockBalance.objects.filter(product__item_type=Product.ItemType.FINISHED_GOOD).aggregate(
                total=Sum("quantity_on_hand")
            )["total"]
            or Decimal("0.000")
        )
        rm_value = (
            StockBalance.objects.filter(
                product__item_type__in=[Product.ItemType.RAW_MATERIAL, Product.ItemType.PACKAGING]
            ).aggregate(total=Sum("total_value"))["total"]
            or Decimal("0.00")
        )
        low_stock_qs = StockBalance.objects.select_related("product", "product__uom").filter(
            product__reorder_level__gt=Decimal("0.000"),
            quantity_on_hand__lte=F("product__reorder_level"),
        )
        low_stock_items = [
            {
                "product_id": b.product_id,
                "sku": b.product.sku,
                "name": b.product.name,
                "quantity_on_hand": str(b.quantity_on_hand),
                "reorder_level": str(b.product.reorder_level),
                "uom_code": b.product.uom.code,
            }
            for b in low_stock_qs
        ]

        if role == User.Role.SALESMAN:
            my_orders = SalesOrder.objects.filter(salesman=user)
            customer_sales = list(
                my_orders.exclude(status=SalesOrder.Status.REJECTED)
                .values("customer__code", "customer__name", "customer__state", "customer__customer_type")
                .annotate(order_count=Count("id"), total_sales=Sum("grand_total"))
                .order_by("-total_sales")
            )
            return Response(
                {
                    "role": role,
                    "kpis": {
                        "my_orders_count": my_orders.count(),
                        "submitted_orders": my_orders.filter(status=SalesOrder.Status.SUBMITTED).count(),
                        "dispatched_orders": my_orders.filter(status=SalesOrder.Status.DISPATCHED).count(),
                        "my_sales_total": str(q2(my_orders.exclude(status=SalesOrder.Status.REJECTED).aggregate(t=Sum("grand_total"))["t"] or 0)),
                        "available_fg_packets": str(fg_qty),
                    },
                    "recent_orders": list(
                        my_orders.values("id", "order_number", "customer__name", "order_date", "status", "grand_total")[:8]
                    ),
                    "customer_sales": customer_sales,
                }
            )

        if role == User.Role.PRODUCTION_SUPERVISOR:
            runs = ProductionRun.objects.all()
            return Response(
                {
                    "role": role,
                    "kpis": {
                        "total_runs": runs.count(),
                        "posted_runs": runs.filter(status=ProductionRun.Status.POSTED).count(),
                        "variance_flagged_runs": runs.filter(is_variance_flagged=True).count(),
                        "rm_and_pkg_stock_value": str(q2(rm_value)),
                        "available_fg_packets": str(fg_qty),
                        "low_stock_count": len(low_stock_items),
                    },
                    "low_stock_items": low_stock_items,
                    "recent_runs": list(
                        runs.values(
                            "id",
                            "run_number",
                            "finished_product__name",
                            "run_date",
                            "expected_output_qty",
                            "actual_good_output",
                            "yield_variance_pct",
                            "is_variance_flagged",
                            "status",
                        )[:8]
                    ),
                }
            )

        # ADMIN or OWNER executive summary
        active_invoices = TaxInvoice.objects.exclude(status=TaxInvoice.Status.CANCELLED)
        sales_total = active_invoices.aggregate(t=Sum("grand_total"))["t"] or Decimal("0.00")
        collected_total = active_invoices.aggregate(t=Sum("paid_amount"))["t"] or Decimal("0.00")
        outstanding_total = active_invoices.aggregate(t=Sum("outstanding_amount"))["t"] or Decimal("0.00")
        gst_total = active_invoices.aggregate(t=Sum("total_gst"))["t"] or Decimal("0.00")

        latest_cost = ProductionCostSheet.objects.select_related("production_run").first()
        stock_breakdown = list(
            StockBalance.objects.select_related("product", "product__uom").values(
                "product__name",
                "product__item_type",
                "product__uom__code",
                "quantity_on_hand",
                "weighted_avg_cost",
                "total_value",
            )
        )

        return Response(
            {
                "role": role,
                "kpis": {
                    "total_revenue": str(q2(sales_total)),
                    "total_collected": str(q2(collected_total)),
                    "total_outstanding": str(q2(outstanding_total)),
                    "total_gst_collected": str(q2(gst_total)),
                    "rm_and_pkg_stock_value": str(q2(rm_value)),
                    "available_fg_packets": str(fg_qty),
                    "pending_orders": SalesOrder.objects.filter(status=SalesOrder.Status.SUBMITTED).count(),
                    "flagged_production_runs": ProductionRun.objects.filter(is_variance_flagged=True).count(),
                    "latest_cost_per_packet": str(latest_cost.cost_per_good_packet) if latest_cost else "0.0000",
                    "latest_gross_margin_pct": str(latest_cost.estimated_gross_margin_pct) if latest_cost else "0.00",
                    "low_stock_count": len(low_stock_items),
                },
                "low_stock_items": low_stock_items,
                "stock_breakdown": stock_breakdown,
                "recent_audit_count": AuditLog.objects.count(),
            }
        )
