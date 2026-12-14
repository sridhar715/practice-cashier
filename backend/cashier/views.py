from datetime import date

from django.contrib.auth import authenticate
from django.db.models import Count, Q, Sum
from django.db.models.deletion import ProtectedError
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import mixins, status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import SAFE_METHODS, AllowAny, BasePermission, IsAdminUser
from rest_framework.response import Response

from .models import Category, Customer, Product, Sale, SaleItem, Shift
from .serializers import (
    CategorySerializer, CheckoutSerializer, CustomerSerializer, ProductSerializer,
    SaleSerializer, ShiftSerializer, display_name,
)
from .services import ZERO, close_shift, create_sale, day_bounds, money, void_sale

LOW_STOCK_LEVEL = 5


def user_payload(user):
    return {"id": user.id, "username": user.username, "name": display_name(user), "is_staff": user.is_staff}


def date_param(request, name, default=None):
    raw = request.query_params.get(name)
    if not raw:
        return default
    parsed = parse_date(raw)
    if parsed is None:
        raise ValidationError({"detail": f"'{name}' must be a date like 2025-01-31."})
    return parsed


class IsStaffOrReadOnly(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return request.method in SAFE_METHODS or request.user.is_staff


# ---------------------------------------------------------------- auth
@api_view(["POST"])
@permission_classes([AllowAny])
def login_view(request):
    user = authenticate(username=request.data.get("username", ""), password=request.data.get("password", ""))
    if user is None or not user.is_active:
        return Response({"detail": "Wrong username or password."}, status=status.HTTP_400_BAD_REQUEST)
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": user_payload(user)})


@api_view(["POST"])
def logout_view(request):
    Token.objects.filter(user=request.user).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
def me_view(request):
    return Response(user_payload(request.user))


# ------------------------------------------------------------ catalogue
class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [IsStaffOrReadOnly]


class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    permission_classes = [IsStaffOrReadOnly]

    def get_queryset(self):
        qs = Product.objects.select_related("category")
        params = self.request.query_params
        if params.get("active") == "1":
            qs = qs.filter(is_active=True)
        if params.get("category"):
            qs = qs.filter(category_id=params["category"])
        term = params.get("search", "").strip()
        if term:
            qs = qs.filter(Q(name__icontains=term) | Q(sku__icontains=term) | Q(barcode__icontains=term))
        return qs

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response(
                {"detail": "This product already has sales. Mark it inactive instead of deleting it."},
                status=status.HTTP_400_BAD_REQUEST,
            )


class CustomerViewSet(viewsets.ModelViewSet):
    serializer_class = CustomerSerializer

    def get_queryset(self):
        qs = Customer.objects.all()
        term = self.request.query_params.get("search", "").strip()
        if term:
            qs = qs.filter(Q(name__icontains=term) | Q(phone__icontains=term))
        return qs


# --------------------------------------------------------------- shifts
class ShiftViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ShiftSerializer

    def get_queryset(self):
        qs = Shift.objects.select_related("cashier")
        return qs if self.request.user.is_staff else qs.filter(cashier=self.request.user)

    @action(detail=False, methods=["get"])
    def current(self, request):
        shift = Shift.objects.filter(cashier=request.user, status=Shift.OPEN).first()
        return Response(ShiftSerializer(shift).data if shift else None)

    @action(detail=False, methods=["post"], url_path="open")
    def open_shift(self, request):
        if Shift.objects.filter(cashier=request.user, status=Shift.OPEN).exists():
            raise ValidationError({"detail": "You already have an open shift."})
        try:
            opening = money(request.data.get("opening_cash", 0))
        except Exception:
            raise ValidationError({"detail": "Opening cash must be a number."})
        if opening < 0:
            raise ValidationError({"detail": "Opening cash cannot be negative."})
        shift = Shift.objects.create(cashier=request.user, opening_cash=opening)
        return Response(ShiftSerializer(shift).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="close")
    def close_shift_action(self, request, pk=None):
        shift = self.get_object()
        try:
            counted = money(request.data.get("closing_cash", ""))
        except Exception:
            raise ValidationError({"detail": "Enter the cash counted in the drawer."})
        if counted < 0:
            raise ValidationError({"detail": "Counted cash cannot be negative."})
        shift = close_shift(shift=shift, closing_cash=counted, note=request.data.get("note", ""))
        return Response(ShiftSerializer(shift).data)


# ---------------------------------------------------------------- sales
class SaleViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    serializer_class = SaleSerializer

    def get_queryset(self):
        qs = Sale.objects.select_related("cashier", "customer").prefetch_related("items")
        if not self.request.user.is_staff:
            qs = qs.filter(cashier=self.request.user)
        if self.action == "list":
            today = timezone.localdate()
            start, _ = day_bounds(date_param(self.request, "from", today))
            _, end = day_bounds(date_param(self.request, "to", today))
            qs = qs.filter(created_at__gte=start, created_at__lt=end)
            term = self.request.query_params.get("search", "").strip()
            if term:
                qs = qs.filter(Q(invoice_no__icontains=term) | Q(customer__phone__icontains=term))
        return qs

    def create(self, request, *args, **kwargs):
        serializer = CheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        sale = create_sale(cashier=request.user, data=serializer.validated_data)
        return Response(SaleSerializer(sale).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], permission_classes=[IsAdminUser])
    def void(self, request, pk=None):
        sale = void_sale(sale_id=self.get_object().pk, reason=request.data.get("reason", ""))
        return Response(SaleSerializer(sale).data)


# -------------------------------------------------------------- reports
@api_view(["GET"])
def summary_view(request):
    day = date_param(request, "date", timezone.localdate())
    start, end = day_bounds(day)
    sales = Sale.objects.filter(created_at__gte=start, created_at__lt=end, status=Sale.COMPLETED)
    if not request.user.is_staff:
        sales = sales.filter(cashier=request.user)

    totals = sales.aggregate(bills=Count("id"), total=Sum("total"), tax=Sum("tax_total"), discount=Sum("discount"))
    by_method = {key: "0.00" for key, _ in Sale.PAYMENT_CHOICES}
    for row in sales.values("payment_method").annotate(total=Sum("total")):
        by_method[row["payment_method"]] = str(money(row["total"]))

    top = (
        SaleItem.objects.filter(sale__in=sales)
        .values("name")
        .annotate(quantity=Sum("quantity"), amount=Sum("line_subtotal"))
        .order_by("-quantity")[:5]
    )
    low = Product.objects.filter(is_active=True, stock__lte=LOW_STOCK_LEVEL).order_by("stock", "name")[:10]
    voided = Sale.objects.filter(created_at__gte=start, created_at__lt=end, status=Sale.VOIDED)
    if not request.user.is_staff:
        voided = voided.filter(cashier=request.user)

    return Response({
        "date": day.isoformat(),
        "bills": totals["bills"] or 0,
        "total": str(money(totals["total"] or 0)),
        "tax": str(money(totals["tax"] or 0)),
        "discount": str(money(totals["discount"] or 0)),
        "voided_bills": voided.count(),
        "by_method": by_method,
        "top_products": [{"name": r["name"], "quantity": r["quantity"], "amount": str(money(r["amount"]))} for r in top],
        "low_stock": [{"id": p.id, "name": p.name, "sku": p.sku, "stock": p.stock} for p in low],
        "low_stock_level": LOW_STOCK_LEVEL,
    })
