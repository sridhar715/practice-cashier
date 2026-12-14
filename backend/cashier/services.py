"""Business logic for billing, kept out of the views so it is easy to test."""
import uuid
from datetime import datetime, time, timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import Count, Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .models import Customer, Product, Sale, SaleItem, Shift

ZERO = Decimal("0.00")


def money(value):
    return Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def day_bounds(day):
    """Start (inclusive) and end (exclusive) of a calendar day in the project's timezone."""
    start = timezone.make_aware(datetime.combine(day, time.min))
    return start, start + timedelta(days=1)


def shift_totals(shift):
    """Completed sales of a shift grouped by payment method."""
    rows = (
        Sale.objects.filter(shift=shift, status=Sale.COMPLETED)
        .values("payment_method")
        .annotate(total=Sum("total"), bills=Count("id"))
    )
    by_method = {key: ZERO for key, _ in Sale.PAYMENT_CHOICES}
    bills = 0
    for row in rows:
        by_method[row["payment_method"]] = money(row["total"] or 0)
        bills += row["bills"]
    return {"bills": bills, "by_method": by_method, "total": sum(by_method.values(), ZERO)}


@transaction.atomic
def create_sale(*, cashier, data):
    shift = Shift.objects.select_for_update().filter(cashier=cashier, status=Shift.OPEN).first()
    if shift is None:
        raise ValidationError({"detail": "Open a shift before billing."})

    # merge duplicate lines of the same product
    wanted = {}
    for row in data["items"]:
        wanted[row["product"].pk] = wanted.get(row["product"].pk, 0) + row["quantity"]

    # lock the product rows (ordered by id to avoid deadlocks) and re-check stock
    products = {
        p.pk: p
        for p in Product.objects.select_for_update().filter(pk__in=wanted.keys(), is_active=True).order_by("pk")
    }
    lines = []
    subtotal = tax_total = ZERO
    for pk, qty in wanted.items():
        product = products.get(pk)
        if product is None:
            raise ValidationError({"detail": "A product in the bill is no longer available."})
        if product.stock < qty:
            raise ValidationError({"detail": f"Not enough stock for {product.name}. Available: {product.stock}."})
        line_subtotal = money(product.price * qty)
        line_tax = money(line_subtotal * product.tax_percent / Decimal(100))
        subtotal += line_subtotal
        tax_total += line_tax
        lines.append((product, qty, line_subtotal, line_tax))

    discount = money(data.get("discount") or 0)
    if discount > subtotal + tax_total:
        raise ValidationError({"detail": "Discount cannot be more than the bill amount."})
    total = money(subtotal + tax_total - discount)

    method = data["payment_method"]
    if method == Sale.CASH:
        amount_paid = money(data["amount_paid"]) if data.get("amount_paid") is not None else total
        if amount_paid < total:
            raise ValidationError({"detail": "Cash received is less than the bill total."})
        change_due = amount_paid - total
    else:  # card / UPI are paid exactly
        amount_paid, change_due = total, ZERO

    customer = None
    phone = (data.get("customer_phone") or "").strip()
    if phone:
        customer, _ = Customer.objects.get_or_create(
            phone=phone, defaults={"name": (data.get("customer_name") or "").strip() or "Customer"}
        )

    sale = Sale.objects.create(
        invoice_no=uuid.uuid4().hex[:30],  # temporary, replaced below once we know the id
        cashier=cashier,
        shift=shift,
        customer=customer,
        subtotal=subtotal,
        tax_total=tax_total,
        discount=discount,
        total=total,
        payment_method=method,
        amount_paid=amount_paid,
        change_due=change_due,
    )
    sale.invoice_no = f"INV-{timezone.localdate():%Y%m%d}-{sale.pk:05d}"
    sale.save(update_fields=["invoice_no"])

    for product, qty, line_subtotal, line_tax in lines:
        SaleItem.objects.create(
            sale=sale,
            product=product,
            name=product.name,
            sku=product.sku,
            unit_price=product.price,
            quantity=qty,
            tax_percent=product.tax_percent,
            line_subtotal=line_subtotal,
            line_tax=line_tax,
        )
        product.stock -= qty
        product.save(update_fields=["stock", "updated_at"])
    return sale


@transaction.atomic
def void_sale(*, sale_id, reason):
    sale = Sale.objects.select_for_update().get(pk=sale_id)
    if sale.status == Sale.VOIDED:
        raise ValidationError({"detail": "This bill is already voided."})
    for item in sale.items.select_related("product"):
        product = Product.objects.select_for_update().get(pk=item.product_id)
        product.stock += item.quantity
        product.save(update_fields=["stock", "updated_at"])
    sale.status = Sale.VOIDED
    sale.voided_at = timezone.now()
    sale.void_reason = (reason or "")[:255]
    sale.save(update_fields=["status", "voided_at", "void_reason"])
    return sale


@transaction.atomic
def close_shift(*, shift, closing_cash, note=""):
    shift = Shift.objects.select_for_update().get(pk=shift.pk)
    if shift.status == Shift.CLOSED:
        raise ValidationError({"detail": "This shift is already closed."})
    totals = shift_totals(shift)
    shift.expected_cash = money(shift.opening_cash + totals["by_method"][Sale.CASH])
    shift.closing_cash = money(closing_cash)
    shift.note = (note or "")[:255]
    shift.closed_at = timezone.now()
    shift.status = Shift.CLOSED
    shift.save()
    return shift
