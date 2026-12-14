from rest_framework import serializers

from .models import Category, Customer, Product, Sale, SaleItem, Shift
from .services import money, shift_totals


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name"]


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True, default=None)

    class Meta:
        model = Product
        fields = ["id", "name", "sku", "barcode", "category", "category_name", "price", "tax_percent", "stock", "is_active"]


class CustomerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ["id", "name", "phone"]


class SaleItemSerializer(serializers.ModelSerializer):
    line_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = SaleItem
        fields = ["id", "product", "name", "sku", "unit_price", "quantity", "tax_percent", "line_subtotal", "line_tax", "line_total"]


def display_name(user):
    return user.get_full_name() or user.username


class SaleSerializer(serializers.ModelSerializer):
    items = SaleItemSerializer(many=True, read_only=True)
    cashier_name = serializers.SerializerMethodField()
    customer_name = serializers.CharField(source="customer.name", read_only=True, default=None)
    customer_phone = serializers.CharField(source="customer.phone", read_only=True, default=None)

    class Meta:
        model = Sale
        fields = [
            "id", "invoice_no", "created_at", "cashier", "cashier_name", "customer_name", "customer_phone",
            "subtotal", "tax_total", "discount", "total", "payment_method", "amount_paid", "change_due",
            "status", "voided_at", "void_reason", "items",
        ]

    def get_cashier_name(self, obj):
        return display_name(obj.cashier)


class CheckoutItemSerializer(serializers.Serializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.filter(is_active=True))
    quantity = serializers.IntegerField(min_value=1)


class CheckoutSerializer(serializers.Serializer):
    items = CheckoutItemSerializer(many=True, allow_empty=False)
    discount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False, default=0)
    payment_method = serializers.ChoiceField(choices=Sale.PAYMENT_CHOICES)
    amount_paid = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False)
    customer_name = serializers.CharField(max_length=120, required=False, allow_blank=True)
    customer_phone = serializers.CharField(max_length=15, required=False, allow_blank=True)


class ShiftSerializer(serializers.ModelSerializer):
    cashier_name = serializers.SerializerMethodField()

    class Meta:
        model = Shift
        fields = ["id", "cashier", "cashier_name", "status", "opened_at", "closed_at", "opening_cash", "closing_cash", "expected_cash", "note"]

    def get_cashier_name(self, obj):
        return display_name(obj.cashier)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        totals = shift_totals(instance)
        data["totals"] = {
            "bills": totals["bills"],
            "total": str(totals["total"]),
            "by_method": {k: str(v) for k, v in totals["by_method"].items()},
        }
        if instance.status == Shift.OPEN:  # live figure while the drawer is still open
            data["expected_cash"] = str(money(instance.opening_cash + totals["by_method"]["cash"]))
        if instance.closing_cash is not None and instance.expected_cash is not None:
            data["difference"] = str(money(instance.closing_cash - instance.expected_cash))
        else:
            data["difference"] = None
        return data
