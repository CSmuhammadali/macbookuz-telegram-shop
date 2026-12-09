from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from apps.accounts import admin_api as auth_admin
from apps.analytics.views import OverviewView
from apps.cart.views import CartItemDetailView, CartItemsView, CartView
from apps.catalog import admin_api as catalog_admin
from apps.catalog.views import CategoryListView, FacetsView, HomeView, ProductDetailView, ProductListView
from apps.core.admin_api import StoreSettingsView
from apps.core.views import HealthView, StoreInfoView
from apps.customers.admin_api import AdminCustomerDetail, AdminCustomerList
from apps.customers.views import MeView
from apps.orders import admin_api as orders_admin
from apps.orders.views import OrderCancelView, OrderDetailView, OrderListCreateView
from apps.promotions import admin_api as promo_admin
from apps.staff.admin_api import AuditLogList, StaffDetail, StaffList

customer_api = [
    path("health/", HealthView.as_view()),
    path("store/", StoreInfoView.as_view()),
    path("home/", HomeView.as_view()),
    path("categories/", CategoryListView.as_view()),
    path("products/", ProductListView.as_view()),
    path("products/facets/", FacetsView.as_view()),
    path("products/<slug:slug>/", ProductDetailView.as_view()),
    path("me/", MeView.as_view()),
    path("cart/", CartView.as_view()),
    path("cart/items/", CartItemsView.as_view()),
    path("cart/items/<int:item_id>/", CartItemDetailView.as_view()),
    path("orders/", OrderListCreateView.as_view()),
    path("orders/<str:number>/", OrderDetailView.as_view()),
    path("orders/<str:number>/cancel/", OrderCancelView.as_view()),
]

staff_api = [
    path("auth/csrf/", auth_admin.CsrfView.as_view()),
    path("auth/login/", auth_admin.LoginView.as_view()),
    path("auth/logout/", auth_admin.LogoutView.as_view()),
    path("auth/me/", auth_admin.MeView.as_view()),
    path("auth/password/", auth_admin.PasswordChangeView.as_view()),
    path("analytics/overview/", OverviewView.as_view()),
    path("categories/", catalog_admin.CategoryListCreate.as_view()),
    path("categories/reorder/", catalog_admin.CategoryReorder.as_view()),
    path("categories/<int:pk>/", catalog_admin.CategoryDetail.as_view()),
    path("categories/<int:pk>/image/", catalog_admin.CategoryImage.as_view()),
    path("attributes/", catalog_admin.AttributeListCreate.as_view()),
    path("attributes/<int:pk>/", catalog_admin.AttributeDetail.as_view()),
    path("attributes/<int:pk>/values/", catalog_admin.AttributeValueCreate.as_view()),
    path("attribute-values/<int:pk>/", catalog_admin.AttributeValueDetail.as_view()),
    path("products/", catalog_admin.ProductListCreate.as_view()),
    path("products/<int:pk>/", catalog_admin.ProductDetail.as_view()),
    path("products/<int:pk>/variants/", catalog_admin.VariantCreate.as_view()),
    path("products/<int:pk>/images/", catalog_admin.ProductImages.as_view()),
    path("products/<int:pk>/images/reorder/", catalog_admin.ProductImagesReorder.as_view()),
    path("images/<int:pk>/", catalog_admin.ProductImageDetail.as_view()),
    path("variants/<int:pk>/", catalog_admin.VariantDetail.as_view()),
    path("variants/<int:pk>/stock/", catalog_admin.VariantStock.as_view()),
    path("variants/<int:pk>/movements/", catalog_admin.VariantMovements.as_view()),
    path("orders/", orders_admin.AdminOrderList.as_view()),
    path("orders/counts/", orders_admin.AdminOrderCounts.as_view()),
    path("orders/<str:number>/", orders_admin.AdminOrderDetail.as_view()),
    path("orders/<str:number>/status/", orders_admin.AdminOrderStatus.as_view()),
    path("orders/<str:number>/notes/", orders_admin.AdminOrderNotes.as_view()),
    path("customers/", AdminCustomerList.as_view()),
    path("customers/<int:pk>/", AdminCustomerDetail.as_view()),
    path("banners/", promo_admin.BannerList.as_view()),
    path("banners/<int:pk>/", promo_admin.BannerDetail.as_view()),
    path("banners/<int:pk>/image/", promo_admin.BannerImage.as_view()),
    path("staff/", StaffList.as_view()),
    path("staff/<int:pk>/", StaffDetail.as_view()),
    path("audit-logs/", AuditLogList.as_view()),
    path("settings/", StoreSettingsView.as_view()),
]

urlpatterns = [
    path("api/v1/", include(customer_api)),
    path("api/v1/admin/", include(staff_api)),
]

if settings.DJANGO_ADMIN_ENABLED:
    urlpatterns.append(path("django-admin/", admin.site.urls))

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
