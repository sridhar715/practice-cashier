from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from cashier.models import Category, Product

PRODUCTS = [
    # name, sku, barcode, category, price, gst%, stock
    ("Basmati Rice 1kg", "RICE-1KG", "8900000000011", "Grocery", "92.00", "5", 60),
    ("Toor Dal 1kg", "DAL-1KG", "8900000000028", "Grocery", "145.00", "5", 40),
    ("Sunflower Oil 1L", "OIL-1L", "8900000000035", "Grocery", "138.00", "5", 35),
    ("Sugar 1kg", "SUG-1KG", "8900000000042", "Grocery", "46.00", "5", 80),
    ("Tea Powder 250g", "TEA-250", "8900000000059", "Grocery", "120.00", "5", 25),
    ("Idli Rice 5kg", "IDLI-5KG", "8900000000066", "Grocery", "310.00", "5", 18),
    ("Full Cream Milk 500ml", "MILK-500", "8900000000073", "Dairy", "30.00", "0", 50),
    ("Curd 400g", "CURD-400", "8900000000080", "Dairy", "35.00", "0", 30),
    ("Butter 100g", "BUT-100", "8900000000097", "Dairy", "58.00", "12", 22),
    ("Good Day Biscuits", "BIS-GD", "8900000000103", "Snacks", "20.00", "18", 100),
    ("Potato Chips 50g", "CHIPS-50", "8900000000110", "Snacks", "20.00", "12", 90),
    ("Mixture 200g", "MIX-200", "8900000000127", "Snacks", "55.00", "12", 28),
    ("Mineral Water 1L", "WTR-1L", "8900000000134", "Beverages", "20.00", "18", 120),
    ("Cola 750ml", "COLA-750", "8900000000141", "Beverages", "40.00", "28", 48),
    ("Soap Bar 100g", "SOAP-100", "8900000000158", "Household", "38.00", "18", 70),
    ("Detergent Powder 1kg", "DET-1KG", "8900000000165", "Household", "125.00", "18", 4),
]


class Command(BaseCommand):
    help = "Create demo users, categories and products (safe to run more than once)."

    def handle(self, *args, **options):
        User = get_user_model()
        if not User.objects.filter(username="admin").exists():
            User.objects.create_superuser("admin", "admin@example.com", "admin123", first_name="Store", last_name="Manager")
            self.stdout.write("Created manager  -> admin / admin123")
        if not User.objects.filter(username="cashier").exists():
            User.objects.create_user("cashier", password="cashier123", first_name="Counter", last_name="One")
            self.stdout.write("Created cashier  -> cashier / cashier123")

        for name, sku, barcode, cat, price, gst, stock in PRODUCTS:
            category, _ = Category.objects.get_or_create(name=cat)
            Product.objects.get_or_create(
                sku=sku,
                defaults=dict(name=name, barcode=barcode, category=category, price=Decimal(price), tax_percent=Decimal(gst), stock=stock),
            )
        self.stdout.write(self.style.SUCCESS(f"Demo data ready ({Product.objects.count()} products)."))
