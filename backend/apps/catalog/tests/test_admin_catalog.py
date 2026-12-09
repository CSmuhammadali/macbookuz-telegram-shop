import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from apps.accounts.models import Role
from apps.catalog.models import ProductImage, ProductVariant
from apps.inventory.models import StockMovement
from apps.staff.models import AuditLog

pytestmark = pytest.mark.django_db


def png_file(name="photo.png", size=(1800, 1200), fmt="PNG"):
    buffer = io.BytesIO()
    Image.new("RGB", size, (200, 30, 30)).save(buffer, format=fmt)
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")


def test_full_product_creation_flow(staff_client, catalog):
    client, _ = staff_client(Role.MANAGER)
    created = client.post(
        "/api/v1/admin/products/",
        {
            "name": "MacBook Air 13 M4",
            "category": catalog["category"].pk,
            "specs": [{"title": "Ekran", "items": [{"label": "Diagonal", "value": '13.6"'}, {"label": "", "value": "x"}]}],
            "is_new": True,
        },
        format="json",
    )
    assert created.status_code == 201, created.data
    product_id = created.data["id"]
    assert created.data["slug"] == "macbook-air-13-m4"
    assert created.data["specs"] == [{"title": "Ekran", "items": [{"label": "Diagonal", "value": '13.6"'}]}]

    variant = client.post(
        f"/api/v1/admin/products/{product_id}/variants/",
        {"value_ids": [catalog["ram18"].pk, catalog["black"].pk], "price": 14_000_000, "stock": 4},
        format="json",
    )
    assert variant.status_code == 201, variant.data
    assert variant.data["is_default"] is True
    assert variant.data["quantity"] == 4
    assert variant.data["sku"]
    assert StockMovement.objects.filter(variant_id=variant.data["id"]).count() == 1

    duplicate = client.post(
        f"/api/v1/admin/products/{product_id}/variants/",
        {"value_ids": [catalog["black"].pk, catalog["ram18"].pk], "price": 15_000_000},
        format="json",
    )
    assert duplicate.status_code == 400
    two_rams = client.post(
        f"/api/v1/admin/products/{product_id}/variants/",
        {"value_ids": [catalog["ram18"].pk, catalog["ram36"].pk], "price": 15_000_000},
        format="json",
    )
    assert two_rams.status_code == 400
    bad_compare = client.post(
        f"/api/v1/admin/products/{product_id}/variants/",
        {"value_ids": [catalog["ram36"].pk], "price": 15_000_000, "compare_at_price": 14_000_000},
        format="json",
    )
    assert bad_compare.status_code == 400

    second = client.post(
        f"/api/v1/admin/products/{product_id}/variants/",
        {"value_ids": [catalog["ram36"].pk, catalog["black"].pk], "price": 18_000_000, "is_default": True},
        format="json",
    )
    assert second.status_code == 201
    assert ProductVariant.objects.filter(product_id=product_id, is_default=True).count() == 1

    upload = client.post(
        f"/api/v1/admin/products/{product_id}/images/", {"images": [png_file(), png_file("b.png")]},
        format="multipart",
    )
    assert upload.status_code == 201, upload.data
    image = ProductImage.objects.filter(product_id=product_id).first()
    assert image.image.name.endswith(".webp") and image.thumbnail.name.endswith("_t.webp")
    assert max(Image.open(image.image.path).size) == 1600

    public = client.get("/api/v1/products/macbook-air-13-m4/")
    assert public.status_code == 200
    assert len(public.data["variants"]) == 2
    assert len(public.data["images"]) == 2


def test_price_change_is_audited_and_stock_endpoint(staff_client, catalog):
    client, _ = staff_client(Role.MANAGER)
    response = client.patch(f"/api/v1/admin/variants/{catalog['v1'].pk}/", {"price": 19_500_000}, format="json")
    assert response.status_code == 200
    log = AuditLog.objects.get(action="variant.price_changed")
    assert log.changes["price"] == [20_000_000, 19_500_000]
    response = client.post(f"/api/v1/admin/variants/{catalog['v1'].pk}/stock/", {"quantity": 9, "note": "Kirim"},
                           format="json")
    assert response.data["quantity"] == 9
    movements = client.get(f"/api/v1/admin/variants/{catalog['v1'].pk}/movements/").data["results"]
    assert movements[0]["delta"] == 4 and movements[0]["reason"] == "RESTOCK"
    assert client.post(f"/api/v1/admin/variants/{catalog['v1'].pk}/stock/", {"quantity": -1},
                       format="json").status_code == 400


def test_upload_rejects_non_images_and_oversized(staff_client, catalog, settings):
    client, _ = staff_client(Role.MANAGER)
    product_id = catalog["product"].pk
    fake = SimpleUploadedFile("evil.png", b"<?php echo 'x'; ?>", content_type="image/png")
    response = client.post(f"/api/v1/admin/products/{product_id}/images/", {"images": [fake]}, format="multipart")
    assert response.status_code == 400
    assert response.data["error"]["code"] == "image_invalid"
    gif = io.BytesIO()
    Image.new("RGB", (10, 10)).save(gif, format="GIF")
    response = client.post(
        f"/api/v1/admin/products/{product_id}/images/",
        {"images": [SimpleUploadedFile("a.gif", gif.getvalue(), content_type="image/gif")]},
        format="multipart",
    )
    assert response.data["error"]["code"] == "image_format"
    settings.MAX_IMAGE_UPLOAD_BYTES = 100
    response = client.post(f"/api/v1/admin/products/{product_id}/images/", {"images": [png_file()]},
                           format="multipart")
    assert response.data["error"]["code"] == "image_too_large"
    assert ProductImage.objects.count() == 0


def test_category_rules(staff_client, catalog):
    client, _ = staff_client(Role.MANAGER)
    created = client.post("/api/v1/admin/categories/", {"name": "iPhone"}, format="json")
    assert created.status_code == 201 and created.data["slug"] == "iphone"
    blocked = client.delete(f"/api/v1/admin/categories/{catalog['category'].pk}/")
    assert blocked.status_code == 409
    client.post("/api/v1/admin/categories/reorder/", {"ids": [created.data["id"], catalog["category"].pk]},
                format="json")
    names = [c["name"] for c in client.get("/api/v1/admin/categories/").data]
    assert names == ["iPhone", "MacBook Pro"]
    assert client.delete(f"/api/v1/admin/categories/{created.data['id']}/").status_code == 204


def test_attribute_values_in_use_cannot_be_deleted(staff_client, catalog):
    client, _ = staff_client(Role.MANAGER)
    assert client.delete(f"/api/v1/admin/attribute-values/{catalog['ram18'].pk}/").status_code == 409
    new_value = client.post(f"/api/v1/admin/attributes/{catalog['ram'].pk}/values/", {"value": "64 GB"}, format="json")
    assert new_value.status_code == 201
    assert client.post(f"/api/v1/admin/attributes/{catalog['ram'].pk}/values/", {"value": "64 gb"},
                       format="json").status_code == 409
    assert client.delete(f"/api/v1/admin/attribute-values/{new_value.data['id']}/").status_code == 204
    attr = client.post("/api/v1/admin/attributes/", {"name": "Diagonal", "code": "diagonal"}, format="json")
    assert attr.status_code == 201
