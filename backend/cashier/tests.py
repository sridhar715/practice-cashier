from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from .models import Product, Shift

User = get_user_model()


class CashierFlowTests(APITestCase):
    def setUp(self):
        self.cashier = User.objects.create_user("c1", password="pw12345!")
        self.manager = User.objects.create_user("m1", password="pw12345!", is_staff=True)
        self.product = Product.objects.create(name="Rice", sku="R1", price=Decimal("100"), tax_percent=Decimal("18"), stock=10)
        self.as_user(self.cashier)

    def as_user(self, user):
        token, _ = Token.objects.get_or_create(user=user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

    def bill(self, qty=2, **extra):
        body = {"items": [{"product": self.product.pk, "quantity": qty}], "payment_method": "cash", **extra}
        return self.client.post("/api/sales/", body, format="json")

    def test_login(self):
        self.client.credentials()
        ok = self.client.post("/api/auth/login/", {"username": "c1", "password": "pw12345!"}, format="json")
        bad = self.client.post("/api/auth/login/", {"username": "c1", "password": "nope"}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.assertIn("token", ok.data)
        self.assertEqual(bad.status_code, 400)

    def test_billing_needs_open_shift(self):
        res = self.bill()
        self.assertEqual(res.status_code, 400)
        self.assertIn("shift", res.data["detail"].lower())

    def test_cash_sale_totals_stock_and_invoice(self):
        self.client.post("/api/shifts/open/", {"opening_cash": "500"}, format="json")
        res = self.bill(qty=2, discount="10", amount_paid="300", customer_phone="9876543210", customer_name="Ravi")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(Decimal(res.data["subtotal"]), Decimal("200.00"))
        self.assertEqual(Decimal(res.data["tax_total"]), Decimal("36.00"))
        self.assertEqual(Decimal(res.data["total"]), Decimal("226.00"))
        self.assertEqual(Decimal(res.data["change_due"]), Decimal("74.00"))
        self.assertTrue(res.data["invoice_no"].startswith("INV-"))
        self.assertEqual(res.data["customer_name"], "Ravi")
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 8)

    def test_cash_short_and_out_of_stock_are_rejected(self):
        self.client.post("/api/shifts/open/", {"opening_cash": "0"}, format="json")
        self.assertEqual(self.bill(qty=1, amount_paid="50").status_code, 400)
        self.assertEqual(self.bill(qty=11).status_code, 400)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 10)

    def test_close_shift_expected_cash_and_difference(self):
        self.client.post("/api/shifts/open/", {"opening_cash": "500"}, format="json")
        self.bill(qty=1)  # cash sale of 118
        shift = Shift.objects.get()
        res = self.client.post(f"/api/shifts/{shift.pk}/close/", {"closing_cash": "600"}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(Decimal(res.data["expected_cash"]), Decimal("618.00"))
        self.assertEqual(Decimal(res.data["difference"]), Decimal("-18.00"))
        self.assertEqual(self.bill(qty=1).status_code, 400)  # shift closed -> cannot bill

    def test_only_manager_can_void_and_stock_returns(self):
        self.client.post("/api/shifts/open/", {"opening_cash": "0"}, format="json")
        sale_id = self.bill(qty=3).data["id"]
        self.assertEqual(self.client.post(f"/api/sales/{sale_id}/void/", {}, format="json").status_code, 403)
        self.as_user(self.manager)
        res = self.client.post(f"/api/sales/{sale_id}/void/", {"reason": "wrong item"}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 10)

    def test_products_write_is_staff_only_and_summary_works(self):
        payload = {"name": "Dal", "sku": "D1", "price": "50", "tax_percent": "5", "stock": 5}
        self.assertEqual(self.client.post("/api/products/", payload, format="json").status_code, 403)
        self.as_user(self.manager)
        self.assertEqual(self.client.post("/api/products/", payload, format="json").status_code, 201)
        res = self.client.get("/api/reports/summary/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["bills"], 0)
