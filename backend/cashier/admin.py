from django.contrib import admin

from .models import Category, Customer, Product, Sale, SaleItem, Shift


class SaleItemInline(admin.TabularInline):
    model = SaleItem
    extra = 0
    readonly_fields = ("product", "name", "sku", "unit_price", "quantity", "tax_percent", "line_subtotal", "line_tax")
    can_delete = False


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ("name", "sku", "category", "price", "tax_percent", "stock", "is_active")
    list_filter = ("category", "is_active")
    search_fields = ("name", "sku", "barcode")


@admin.register(Sale)
class SaleAdmin(admin.ModelAdmin):
    list_display = ("invoice_no", "created_at", "cashier", "total", "payment_method", "status")
    list_filter = ("status", "payment_method")
    search_fields = ("invoice_no",)
    inlines = [SaleItemInline]


admin.site.register(Category)
admin.site.register(Customer)
admin.site.register(Shift)
