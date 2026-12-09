import pytest

from apps.catalog.models import Category, Product, ProductVariant
from apps.inventory.models import Inventory

pytestmark = pytest.mark.django_db


def test_product_list_shows_cards_with_min_price_and_badges(api, catalog):
    response = api.get("/api/v1/products/")
    assert response.status_code == 200
    assert response.data["count"] == 1
    card = response.data["results"][0]
    assert card["slug"] == "mbp-14"
    assert card["price"] == 20_000_000
    assert card["stock_status"] == "in_stock"
    assert card["variants_count"] == 2
    assert card["config"] == "18 GB · Space Black"


def test_inactive_products_categories_and_variantless_products_are_hidden(api, catalog):
    Product.objects.create(category=catalog["category"], name="No variants", slug="empty")
    hidden_cat = Category.objects.create(name="Hidden", slug="hidden", is_active=False)
    p = Product.objects.create(category=hidden_cat, name="Hidden product", slug="hidden-p")
    ProductVariant.objects.create(product=p, sku="H-1", price=100)
    assert api.get("/api/v1/products/").data["count"] == 1
    assert api.get("/api/v1/products/empty/").status_code == 404
    catalog["product"].is_active = False
    catalog["product"].save()
    assert api.get("/api/v1/products/").data["count"] == 0
    assert api.get("/api/v1/products/mbp-14/").status_code == 404


def test_filters_search_and_ordering(api, catalog):
    cheap = Product.objects.create(category=catalog["category"], name="Magic Mouse", slug="mouse")
    variant = ProductVariant.objects.create(product=cheap, sku="MM-1", price=1_000_000)
    Inventory.objects.create(variant=variant, quantity=0)

    assert [p["slug"] for p in api.get("/api/v1/products/?ordering=price_asc").data["results"]] == ["mouse", "mbp-14"]
    assert [p["slug"] for p in api.get("/api/v1/products/?ordering=price_desc").data["results"]] == ["mbp-14", "mouse"]
    assert api.get("/api/v1/products/?min_price=5000000").data["count"] == 1
    assert api.get("/api/v1/products/?max_price=5000000").data["count"] == 1
    assert [p["slug"] for p in api.get("/api/v1/products/?in_stock=true").data["results"]] == ["mbp-14"]
    assert api.get("/api/v1/products/?search=magic").data["results"][0]["slug"] == "mouse"
    assert api.get("/api/v1/products/?search=MBP14-36").data["results"][0]["slug"] == "mbp-14"
    assert api.get("/api/v1/products/?category=macbook-pro").data["count"] == 2
    assert api.get("/api/v1/products/?category=nope").data["count"] == 0
    ram36 = catalog["ram36"].pk
    assert [p["slug"] for p in api.get(f"/api/v1/products/?values={ram36}").data["results"]] == ["mbp-14"]
    assert api.get("/api/v1/products/?discounted=true").data["count"] == 1


def test_product_detail_has_variants_attributes_and_related(api, catalog):
    response = api.get("/api/v1/products/mbp-14/")
    assert response.status_code == 200
    data = response.data
    assert data["default_variant_id"] == catalog["v1"].pk
    variants = {v["sku"]: v for v in data["variants"]}
    assert variants["MBP14-18"]["price"] == 20_000_000
    assert variants["MBP14-36"]["price"] == 30_000_000
    assert variants["MBP14-36"]["discount_percent"] == 6
    assert variants["MBP14-36"]["stock_status"] == "low_stock"
    assert variants["MBP14-36"]["max_quantity"] == 1
    codes = [a["code"] for a in data["attributes"]]
    assert codes == ["ram", "color"]
    assert [v["value"] for v in data["attributes"][0]["values"]] == ["18 GB", "36 GB"]
    assert data["related"] == []


def test_variant_that_is_out_of_stock_is_not_default(api, catalog):
    catalog["v1"].inventory.quantity = 0
    catalog["v1"].inventory.save()
    assert api.get("/api/v1/products/mbp-14/").data["default_variant_id"] == catalog["v2"].pk


def test_home_and_categories_and_facets(api, catalog):
    home = api.get("/api/v1/home/").data
    assert [p["slug"] for p in home["featured"]] == ["mbp-14"]
    assert home["offers"][0]["slug"] == "mbp-14"
    assert home["categories"][0]["product_count"] == 1
    categories = api.get("/api/v1/categories/").data
    assert categories[0]["slug"] == "macbook-pro"
    facets = api.get("/api/v1/products/facets/?category=macbook-pro").data
    assert facets["price_min"] == 20_000_000 and facets["price_max"] == 30_000_000
    assert [a["code"] for a in facets["attributes"]] == ["ram"]


def test_russian_content_falls_back_to_uzbek(api, catalog):
    catalog["category"].name_ru = "МакБук Про"
    catalog["category"].save()
    data = api.get("/api/v1/categories/", HTTP_ACCEPT_LANGUAGE="ru").data
    assert data[0]["name"] == "МакБук Про"
    product = api.get("/api/v1/products/mbp-14/?lang=ru").data
    assert product["name"] == 'MacBook Pro 14"'
