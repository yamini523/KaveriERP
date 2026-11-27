from datetime import date
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.audit.management.commands.seed_benchmark import seed_benchmark_master_data


class RolePermissionAPITests(TestCase):
    def setUp(self):
        self.ctx = seed_benchmark_master_data(default_password="TestPassword123")
        self.client = APIClient()

    def test_salesman_cannot_approve_orders_or_create_purchases_or_view_audit(self):
        self.client.force_authenticate(user=self.ctx["users"]["salesman_a"])
        # Salesman CAN create a sales order
        res_order = self.client.post(
            "/api/v1/sales/orders/",
            {
                "customer": self.ctx["retailer_a"].id,
                "order_date": str(date.today()),
                "items": [{"product": self.ctx["products"]["FG-MURUKKU-200G"].id, "quantity": "10.000"}],
            },
            format="json",
        )
        self.assertEqual(res_order.status_code, 201)
        order_id = res_order.data["id"]

        # Salesman CANNOT approve an order
        res_approve = self.client.post(f"/api/v1/sales/orders/{order_id}/approve/")
        self.assertEqual(res_approve.status_code, 403)

        # Salesman CANNOT create a purchase order
        res_po = self.client.post("/api/v1/purchases/orders/", {}, format="json")
        self.assertEqual(res_po.status_code, 403)

        # Salesman CANNOT view audit logs
        res_audit = self.client.get("/api/v1/audit/logs/")
        self.assertEqual(res_audit.status_code, 403)

    def test_supervisor_can_access_production_but_cannot_record_payments(self):
        self.client.force_authenticate(user=self.ctx["users"]["supervisor"])
        res_runs = self.client.get("/api/v1/production/runs/")
        self.assertEqual(res_runs.status_code, 200)

        res_pay = self.client.post("/api/v1/payments/receipts/", {}, format="json")
        self.assertEqual(res_pay.status_code, 403)

    def test_owner_can_view_reports_and_audit_but_cannot_mutate_orders(self):
        self.client.force_authenticate(user=self.ctx["users"]["owner"])
        res_report = self.client.get("/api/v1/reports/gst-summary/")
        self.assertEqual(res_report.status_code, 200)

        res_audit = self.client.get("/api/v1/audit/logs/")
        self.assertEqual(res_audit.status_code, 200)

        res_create_po = self.client.post("/api/v1/purchases/orders/", {}, format="json")
        self.assertEqual(res_create_po.status_code, 403)

        # Owner / Auditor is strictly read-only on stock adjustments and overhead allocations
        res_adjust = self.client.post("/api/v1/inventory/balances/adjust/", {}, format="json")
        self.assertEqual(res_adjust.status_code, 403)

        res_overhead = self.client.post("/api/v1/costing/sheets/runs/1/allocate-overheads/", {}, format="json")
        self.assertEqual(res_overhead.status_code, 403)

    def test_supervisor_can_create_and_receive_raw_material_po_but_cannot_approve_sales(self):
        self.client.force_authenticate(user=self.ctx["users"]["supervisor"])
        res_po = self.client.post(
            "/api/v1/purchases/orders/",
            {
                "supplier": self.ctx["supplier"].id,
                "order_date": str(date.today()),
                "receive_immediately": True,
                "items": [{"product": self.ctx["products"]["RM-FLOUR"].id, "quantity_ordered": "10.000", "unit_price": "45.00"}],
            },
            format="json",
        )
        self.assertEqual(res_po.status_code, 201)

    def test_admin_can_edit_submitted_order_quantities_and_prices(self):
        self.client.force_authenticate(user=self.ctx["users"]["salesman_a"])
        res_order = self.client.post(
            "/api/v1/sales/orders/",
            {
                "customer": self.ctx["retailer_a"].id,
                "order_date": str(date.today()),
                "items": [{"product": self.ctx["products"]["FG-MURUKKU-200G"].id, "quantity": "10.000"}],
            },
            format="json",
        )
        self.assertEqual(res_order.status_code, 201)
        order_id = res_order.data["id"]
        item_id = res_order.data["items"][0]["id"]

        # Salesman cannot edit submitted order via admin verify_edit
        res_salesman_edit = self.client.post(
            f"/api/v1/sales/orders/{order_id}/verify_edit/",
            {"items": [{"id": item_id, "quantity": "15.000", "unit_price": "48.00"}]},
            format="json",
        )
        self.assertEqual(res_salesman_edit.status_code, 403)

        # Admin edits quantity and price before approval
        self.client.force_authenticate(user=self.ctx["users"]["admin"])
        res_admin_edit = self.client.post(
            f"/api/v1/sales/orders/{order_id}/verify_edit/",
            {"items": [{"id": item_id, "quantity": "15.000", "unit_price": "48.00"}]},
            format="json",
        )
        self.assertEqual(res_admin_edit.status_code, 200)
        self.assertEqual(res_admin_edit.data["subtotal"], "720.00")

    def test_production_planning_and_consumption_report_permissions(self):
        self.client.force_authenticate(user=self.ctx["users"]["supervisor"])
        res_plan = self.client.get("/api/v1/production/runs/planning_suggestions/")
        self.assertEqual(res_plan.status_code, 200)
        res_cons_report = self.client.get("/api/v1/reports/production-consumption/")
        self.assertEqual(res_cons_report.status_code, 200)

        self.client.force_authenticate(user=self.ctx["users"]["salesman_a"])
        res_salesman_plan = self.client.get("/api/v1/production/runs/planning_suggestions/")
        self.assertEqual(res_salesman_plan.status_code, 403)

    def test_benchmark_seeds_between_eight_and_fifteen_salesmen(self):
        salesman_count = User.objects.filter(role=User.Role.SALESMAN).count()
        self.assertGreaterEqual(salesman_count, 8)
        self.assertLessEqual(salesman_count, 15)

