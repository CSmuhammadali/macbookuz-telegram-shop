"""Create the initial categories/attributes and a clearly-labelled DEMO catalog.

Demo products and banners have ``is_demo=True``: prices, stock and specs are
samples for presentation only and must be replaced with real inventory
(``python manage.py purge_demo`` removes them).
"""

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.catalog import demo_art
from apps.catalog.models import Attribute, AttributeValue, Category, Product, ProductImage, ProductVariant
from apps.core.images import process_image
from apps.inventory.models import Inventory, StockMovement
from apps.promotions.models import Banner

CATEGORIES = [
    ("macbook-air", "MacBook Air", "MacBook Air", "Yengil va jimjit noutbuklar"),
    ("macbook-pro", "MacBook Pro", "MacBook Pro", "Professional ish uchun quvvat"),
    ("iphone", "iPhone", "iPhone", "Smartfonlar"),
    ("ipad", "iPad", "iPad", "Planshetlar"),
    ("accessories", "Aksessuarlar", "Аксессуары", "Apple aksessuarlari"),
]

ATTRIBUTES = [
    # code, name, name_ru, kind, sort, filterable
    ("year", "Yil", "Год", "TEXT", 5, False),
    ("screen", "Ekran", "Экран", "TEXT", 10, True),
    ("chip", "Chip", "Чип", "TEXT", 20, True),
    ("ram", "Operativ xotira", "Оперативная память", "TEXT", 30, True),
    ("storage", "Xotira", "Накопитель", "TEXT", 40, True),
    ("connectivity", "Aloqa", "Связь", "TEXT", 45, False),
    ("color", "Rang", "Цвет", "COLOR", 50, True),
]

ORDERED_VALUES = {
    "ram": ["8 GB", "16 GB", "18 GB", "24 GB", "36 GB", "48 GB"],
    "storage": ["128 GB", "256 GB", "512 GB", "1 TB", "2 TB"],
    "screen": ['11"', '13"', '13.6"', '14"', '15"', '16"'],
    "chip": ["M2", "M3", "M3 Pro", "M4", "M4 Pro", "M4 Max"],
}

COLORS = {
    "Midnight": "#2E3642", "Starlight": "#E7DFD1", "Silver": "#DADBDD", "Sky Blue": "#B9CFDD",
    "Space Black": "#2A2A2C", "Space Gray": "#7A7B7E", "Natural Titanium": "#B9B2A6",
    "Black Titanium": "#3A3A3C", "Desert Titanium": "#C2A68F", "Black": "#2B2B2E", "White": "#F2F1EC",
    "Ultramarine": "#7D8BD8", "Blue": "#A9C1D9",
}

WALLPAPERS = {
    "Midnight": ["#0f1c3f", "#24315e", "#7f5a83", "#f6a5c0"],
    "Starlight": ["#3a2c22", "#a26b4d", "#f3c6a5", "#ffe8d6"],
    "Silver": ["#10223b", "#205b7a", "#6fb1c8", "#e3f3f7"],
    "Sky Blue": ["#0e2a47", "#2e6b9e", "#8cc3e8", "#e8f4fb"],
    "Space Black": ["#120c1f", "#3b1d54", "#b5120b", "#f17a5a"],
    "Space Gray": ["#16181d", "#3c4250", "#8d93a5", "#d8dbe2"],
    "Natural Titanium": ["#1d1a16", "#5b4b3a", "#c9a27e", "#f2dfc6"],
    "Black Titanium": ["#0c0c10", "#2a2a40", "#6a5acd", "#b8a9ff"],
    "Desert Titanium": ["#2a160d", "#8a4b2c", "#e2a073", "#ffe1c4"],
    "Black": ["#0d0d12", "#222a3a", "#5a6e8f", "#b9c7dd"],
    "White": ["#2b1d3a", "#7c4d8a", "#f0a1bf", "#ffe4ee"],
    "Ultramarine": ["#0b1038", "#2b3aa8", "#7d8bd8", "#d9ddff"],
    "Blue": ["#0d2236", "#2f5f8a", "#8fb6da", "#e6f0f9"],
}

NEW, USED = ProductVariant.Condition.NEW, ProductVariant.Condition.USED


def _mac_specs(screen_title, screen, chip_note, ports, extra=()):
    return [
        {"title": "Ekran", "items": [{"label": "Turi", "value": screen_title}, {"label": "Diagonal", "value": screen}]},
        {"title": "Unumdorlik", "items": [{"label": "Protsessor", "value": chip_note}]},
        {"title": "Ulanish", "items": [{"label": "Portlar", "value": ports}, {"label": "Simsiz", "value": "Wi‑Fi, Bluetooth"}]},
        *extra,
    ]


# Each product: dict with base fields + variants list of (values dict, condition, warranty, price, compare, stock)
PRODUCTS = [
    {
        "slug": "macbook-air-13-m4", "category": "macbook-air", "name": 'MacBook Air 13" (M4)',
        "subtitle": "Yengil korpus, uzoq ishlaydigan batareya", "art": "laptop",
        "flags": {"is_featured": True, "is_hit": True, "is_new": True},
        "description": "Har kunlik ish, o'qish va ijod uchun yengil va jimjit noutbuk. Ventilyatorsiz konstruksiya tufayli to'liq sokin ishlaydi.",
        "specs": _mac_specs("Liquid Retina", '13.6"', "Apple M4", "2× Thunderbolt / USB‑C, MagSafe, 3.5 mm audio"),
        "common": {"year": "2025", "screen": '13.6"', "chip": "M4"},
        "colors": ["Midnight", "Starlight", "Sky Blue"],
        "configs": [({"ram": "16 GB", "storage": "256 GB"}, 13_990_000, None, [6, 4, 3]),
                    ({"ram": "16 GB", "storage": "512 GB"}, 16_490_000, None, [3, 2, 0]),
                    ({"ram": "24 GB", "storage": "512 GB"}, 18_990_000, None, [2, 1, 1])],
    },
    {
        "slug": "macbook-air-15-m4", "category": "macbook-air", "name": 'MacBook Air 15" (M4)',
        "subtitle": "Katta ekran, nozik korpus", "art": "laptop_wide", "flags": {"is_new": True},
        "description": "Kattaroq ekran va ingichka korpusni afzal ko'radiganlar uchun. Hujjatlar, jadvallar va multimedia bilan ishlash qulay.",
        "specs": _mac_specs("Liquid Retina", '15.3"', "Apple M4", "2× Thunderbolt / USB‑C, MagSafe, 3.5 mm audio"),
        "common": {"year": "2025", "screen": '15"', "chip": "M4"},
        "colors": ["Midnight", "Silver"],
        "configs": [({"ram": "16 GB", "storage": "256 GB"}, 16_990_000, None, [4, 3]),
                    ({"ram": "16 GB", "storage": "512 GB"}, 19_490_000, None, [2, 2]),
                    ({"ram": "24 GB", "storage": "512 GB"}, 21_990_000, None, [1, 0])],
    },
    {
        "slug": "macbook-pro-14-m4", "category": "macbook-pro", "name": 'MacBook Pro 14" (M4 / M4 Pro)',
        "subtitle": "Liquid Retina XDR ekran, professional unumdorlik", "art": "laptop",
        "flags": {"is_featured": True, "is_hit": True},
        "description": "Dasturlash, video montaj va dizayn uchun mo'ljallangan kuchli noutbuk. Yorqin XDR ekran va keng portlar to'plami.",
        "specs": _mac_specs("Liquid Retina XDR", '14.2"', "Apple M4 / M4 Pro",
                            "Thunderbolt, HDMI, SDXC, MagSafe, 3.5 mm audio"),
        "common": {"year": "2024", "screen": '14"'},
        "colors": ["Space Black", "Silver"],
        "configs": [({"chip": "M4", "ram": "16 GB", "storage": "512 GB"}, 21_490_000, 22_990_000, [3, 2]),
                    ({"chip": "M4 Pro", "ram": "24 GB", "storage": "512 GB"}, 27_990_000, None, [2, 1]),
                    ({"chip": "M4 Pro", "ram": "48 GB", "storage": "1 TB"}, 34_990_000, None, [1, 0])],
    },
    {
        "slug": "macbook-pro-16-m4", "category": "macbook-pro", "name": 'MacBook Pro 16" (M4 Pro / M4 Max)',
        "subtitle": "Eng katta ekran va maksimal quvvat", "art": "laptop_wide", "flags": {"is_new": True},
        "description": "Og'ir loyihalar, 3D va professional video uchun. Katta ekran uzoq ish kunlarida ham qulaylik beradi.",
        "specs": _mac_specs("Liquid Retina XDR", '16.2"', "Apple M4 Pro / M4 Max",
                            "Thunderbolt, HDMI, SDXC, MagSafe, 3.5 mm audio"),
        "common": {"year": "2024", "screen": '16"'},
        "colors": ["Space Black", "Silver"],
        "configs": [({"chip": "M4 Pro", "ram": "24 GB", "storage": "512 GB"}, 34_490_000, None, [2, 1]),
                    ({"chip": "M4 Max", "ram": "36 GB", "storage": "1 TB"}, 49_990_000, None, [1, 1])],
    },
    {
        "slug": "macbook-air-13-m2-used", "category": "macbook-air", "name": 'MacBook Air 13" (M2) — ishlatilgan',
        "subtitle": "Tekshirilgan, yaxshi holatda", "art": "laptop", "flags": {},
        "condition": USED, "warranty": 3,
        "description": "Ishlatilgan, ammo yaxshi holatdagi noutbuk. Sotuvdan oldin texnik ko'rikdan o'tkaziladi. Holati haqida batafsil ma'lumotni menejerdan so'rang.",
        "specs": _mac_specs("Liquid Retina", '13.6"', "Apple M2", "2× Thunderbolt / USB‑C, MagSafe, 3.5 mm audio"),
        "common": {"year": "2022", "screen": '13.6"', "chip": "M2"},
        "colors": ["Midnight", "Space Gray"],
        "configs": [({"ram": "8 GB", "storage": "256 GB"}, 8_490_000, None, [1, 2]),
                    ({"ram": "16 GB", "storage": "512 GB"}, 10_990_000, None, [1, 0])],
    },
    {
        "slug": "macbook-pro-14-m3-pro-used", "category": "macbook-pro", "name": 'MacBook Pro 14" (M3 Pro) — ishlatilgan',
        "subtitle": "Professional model, qulay narxda", "art": "laptop", "flags": {},
        "condition": USED, "warranty": 3,
        "description": "Professional foydalanuvchilar uchun ishlatilgan MacBook Pro. Batareya holati va tashqi ko'rinishi haqida menejerimiz batafsil aytib beradi.",
        "specs": _mac_specs("Liquid Retina XDR", '14.2"', "Apple M3 Pro", "Thunderbolt, HDMI, SDXC, MagSafe"),
        "common": {"year": "2023", "screen": '14"', "chip": "M3 Pro"},
        "colors": ["Space Black"],
        "configs": [({"ram": "18 GB", "storage": "512 GB"}, 19_990_000, 22_490_000, [2])],
    },
    {
        "slug": "iphone-16-pro", "category": "iphone", "name": "iPhone 16 Pro", "art": "phone",
        "subtitle": "Titan korpus, professional kamera tizimi", "flags": {"is_featured": True, "is_hit": True},
        "description": "Titan korpusli flagman smartfon. Kuchli kamera tizimi va yorqin ekran.",
        "specs": [{"title": "Ekran", "items": [{"label": "Diagonal", "value": '6.3"'}, {"label": "Turi", "value": "Super Retina XDR"}]},
                  {"title": "Korpus", "items": [{"label": "Material", "value": "Titan"}]}],
        "common": {"year": "2024"},
        "colors": ["Natural Titanium", "Black Titanium", "Desert Titanium"],
        "configs": [({"storage": "128 GB"}, 14_490_000, None, [5, 4, 2]),
                    ({"storage": "256 GB"}, 15_990_000, None, [3, 3, 1]),
                    ({"storage": "512 GB"}, 18_990_000, None, [1, 0, 1])],
    },
    {
        "slug": "iphone-16", "category": "iphone", "name": "iPhone 16", "art": "phone",
        "subtitle": "Yorqin ranglar, ishonchli kundalik smartfon", "flags": {},
        "description": "Har kunlik foydalanish uchun zamonaviy smartfon: tez ishlaydi, sifatli suratga oladi.",
        "specs": [{"title": "Ekran", "items": [{"label": "Diagonal", "value": '6.1"'}, {"label": "Turi", "value": "Super Retina XDR"}]}],
        "common": {"year": "2024"},
        "colors": ["Black", "White", "Ultramarine"],
        "configs": [({"storage": "128 GB"}, 10_490_000, 10_990_000, [6, 3, 4]),
                    ({"storage": "256 GB"}, 12_490_000, None, [2, 2, 1])],
    },
    {
        "slug": "ipad-air-11-m2", "category": "ipad", "name": 'iPad Air 11" (M2)', "art": "tablet",
        "subtitle": "Ish va ijod uchun yengil planshet", "flags": {},
        "description": "O'qish, chizish va ish uchun qulay planshet. Apple Pencil va klaviatura bilan ishlaydi.",
        "specs": [{"title": "Ekran", "items": [{"label": "Diagonal", "value": '11"'}, {"label": "Turi", "value": "Liquid Retina"}]}],
        "common": {"year": "2024", "chip": "M2", "screen": '11"', "connectivity": "Wi‑Fi"},
        "colors": ["Space Gray", "Blue"],
        "configs": [({"storage": "128 GB"}, 7_990_000, None, [4, 3]), ({"storage": "256 GB"}, 9_190_000, None, [2, 1])],
    },
    {
        "slug": "ipad-pro-11-m4", "category": "ipad", "name": 'iPad Pro 11" (M4)', "art": "tablet",
        "subtitle": "Eng yupqa va kuchli iPad", "flags": {"is_new": True, "is_featured": True},
        "description": "Professional ijodkorlar uchun planshet: OLED ekran, M4 chip va Apple Pencil Pro bilan ishlash imkoniyati.",
        "specs": [{"title": "Ekran", "items": [{"label": "Diagonal", "value": '11"'}, {"label": "Turi", "value": "Ultra Retina XDR (OLED)"}]}],
        "common": {"year": "2024", "chip": "M4", "screen": '11"', "connectivity": "Wi‑Fi"},
        "colors": ["Space Black", "Silver"],
        "configs": [({"storage": "256 GB"}, 13_990_000, None, [2, 2]), ({"storage": "512 GB"}, 16_490_000, None, [1, 0])],
    },
    {
        "slug": "airpods-pro-2", "category": "accessories", "name": "AirPods Pro 2", "art": "earbuds",
        "subtitle": "Faol shovqinni bostirish", "flags": {"is_hit": True},
        "description": "Faol shovqin bostirish va shaffof rejimga ega simsiz quloqchinlar. USB‑C quvvatlash qutisi bilan.",
        "specs": [{"title": "Asosiy", "items": [{"label": "Ulanish", "value": "Bluetooth"}, {"label": "Quvvatlash", "value": "USB‑C"}]}],
        "common": {}, "colors": ["White"],
        "configs": [({}, 3_190_000, 3_490_000, [9])],
    },
    {
        "slug": "magic-mouse", "category": "accessories", "name": "Magic Mouse", "art": "mouse",
        "subtitle": "Multi‑Touch sirt", "flags": {},
        "description": "Ingichka simsiz sichqoncha, Multi‑Touch sirt orqali imo-ishoralarni qo'llab-quvvatlaydi.",
        "specs": [{"title": "Asosiy", "items": [{"label": "Ulanish", "value": "Bluetooth"}, {"label": "Quvvatlash", "value": "USB‑C"}]}],
        "common": {}, "colors": ["White", "Black"],
        "configs": [({}, 1_090_000, None, [5, 2])],
    },
    {
        "slug": "apple-pencil-pro", "category": "accessories", "name": "Apple Pencil Pro", "art": "pencil",
        "subtitle": "Aniq chizish va yozish uchun", "flags": {"is_new": True},
        "description": "Mos iPad modellarida chizish, eskiz va qo'lda yozish uchun stilus.",
        "specs": [{"title": "Moslik", "items": [{"label": "Qurilmalar", "value": "Mos iPad modellari (sotuvchidan aniqlang)"}]}],
        "common": {}, "colors": ["White"],
        "configs": [({}, 1_690_000, None, [4])],
    },
    {
        "slug": "usb-c-power-adapter-35w", "category": "accessories", "name": "35W USB‑C quvvat adapteri",
        "art": "charger", "subtitle": "Ikki portli tezkor quvvatlash", "flags": {},
        "description": "Ikki qurilmani bir vaqtda quvvatlash uchun ixcham adapter.",
        "specs": [{"title": "Asosiy", "items": [{"label": "Quvvat", "value": "35 W"}, {"label": "Portlar", "value": "2× USB‑C"}]}],
        "common": {}, "colors": ["White"],
        "configs": [({}, 690_000, None, [0])],
    },
]

BANNERS = [
    {"eyebrow": "Yangi", "title": "MacBook Pro", "subtitle": "M4 Pro chip bilan professional darajadagi quvvat.",
     "cta": "Ko'rish", "theme": "DARK", "product": "macbook-pro-14-m4", "art": ("laptop", "Space Black")},
    {"eyebrow": "Ommabop", "title": "MacBook Air", "subtitle": "Yengil. Jimjit. Kun bo'yi siz bilan.",
     "cta": "Tanlash", "theme": "BRAND", "product": "macbook-air-13-m4", "art": ("laptop", "Starlight")},
    {"eyebrow": "iPhone", "title": "iPhone 16 Pro", "subtitle": "Titan korpus va professional kamera.",
     "cta": "Katalog", "theme": "LIGHT", "category": "iphone", "art": ("phone", "Natural Titanium")},
]


def _image_file(kind, color, seed):
    png = demo_art.render(kind, COLORS[color], WALLPAPERS.get(color, WALLPAPERS["Silver"]), seed=seed)
    return SimpleUploadedFile(f"{kind}.png", png, content_type="image/png")


class Command(BaseCommand):
    help = "Create base categories/attributes and a DEMO catalog (is_demo=True)."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete existing demo data first")
        parser.add_argument("--structure-only", action="store_true", help="Only categories and attributes")

    @transaction.atomic
    def handle(self, *args, reset=False, structure_only=False, **options):
        if reset:
            self._purge()
        categories = self._categories()
        values = self._attributes()
        if structure_only:
            self.stdout.write(self.style.SUCCESS("Categories and attributes are ready."))
            return
        if Product.objects.filter(is_demo=True).exists():
            self.stdout.write("Demo products already exist (use --reset to recreate).")
            return
        products = {}
        for index, spec in enumerate(PRODUCTS):
            products[spec["slug"]] = self._product(spec, index, categories, values)
        for index, banner in enumerate(BANNERS):
            self._banner(banner, index, products, categories)
        self.stdout.write(self.style.SUCCESS(f"Created {len(products)} demo products and {len(BANNERS)} banners."))

    def _purge(self):
        for product in Product.objects.filter(is_demo=True):
            for image in product.images.all():
                image.delete()
            product.delete()
        for banner in Banner.objects.filter(is_demo=True):
            if banner.image:
                banner.image.delete(save=False)
            banner.delete()

    def _categories(self):
        result = {}
        for order, (slug, name, name_ru, description) in enumerate(CATEGORIES):
            category, _ = Category.objects.get_or_create(
                slug=slug, defaults={"name": name, "name_ru": name_ru, "description": description, "sort_order": order}
            )
            result[slug] = category
        return result

    def _attributes(self):
        values = {}
        for code, name, name_ru, kind, sort, filterable in ATTRIBUTES:
            attribute, _ = Attribute.objects.get_or_create(
                code=code,
                defaults={"name": name, "name_ru": name_ru, "kind": kind, "sort_order": sort, "is_filterable": filterable},
            )
            values[code] = attribute
        return values

    def _value(self, attributes, code, raw):
        attribute = attributes[code]
        defaults = {"sort_order": 0}
        if code in ORDERED_VALUES and raw in ORDERED_VALUES[code]:
            defaults["sort_order"] = ORDERED_VALUES[code].index(raw)
        if code == "color":
            defaults["color_hex"] = COLORS[raw]
        value, _ = AttributeValue.objects.get_or_create(attribute=attribute, value=raw, defaults=defaults)
        return value

    def _product(self, spec, index, categories, attributes):
        product = Product.objects.create(
            category=categories[spec["category"]],
            name=spec["name"],
            slug=spec["slug"],
            subtitle=spec.get("subtitle", ""),
            description=spec["description"],
            specs=spec["specs"],
            sort_order=index,
            is_demo=True,
            **spec["flags"],
        )
        condition = spec.get("condition", NEW)
        warranty = spec.get("warranty", 12)
        common = [self._value(attributes, code, raw) for code, raw in spec["common"].items()]
        color_values = {}
        for color in spec["colors"]:
            color_values[color] = self._value(attributes, "color", color)

        first = True
        for config_index, (config, price, compare, stocks) in enumerate(spec["configs"]):
            config_values = [self._value(attributes, code, raw) for code, raw in config.items()]
            for color, stock in zip(spec["colors"], stocks):
                sku = f"DEMO-{spec['slug'][:18].upper()}-{config_index}{spec['colors'].index(color)}"
                variant = ProductVariant.objects.create(
                    product=product,
                    sku=sku,
                    condition=condition,
                    warranty_months=warranty,
                    price=price,
                    compare_at_price=compare,
                    is_default=first,
                    sort_order=config_index,
                )
                variant.values.set([*common, *config_values, color_values[color]])
                Inventory.objects.create(variant=variant, quantity=stock)
                if stock:
                    StockMovement.objects.create(
                        variant=variant, delta=stock, quantity_after=stock,
                        reason=StockMovement.Reason.INITIAL, note="Demo",
                    )
                first = False

        for order, color in enumerate(spec["colors"]):
            main, thumb, (w, h) = process_image(_image_file(spec["art"], color, seed=index * 10 + order))
            image = ProductImage(
                product=product, alt=f"{product.name} — {color}", color_value=color_values[color],
                width=w, height=h, sort_order=order,
            )
            image.image.save(main.name, main, save=False)
            image.thumbnail.save(thumb.name, thumb, save=False)
            image.save()
        return product

    def _banner(self, spec, index, products, categories):
        banner = Banner(
            eyebrow=spec["eyebrow"], title=spec["title"], subtitle=spec["subtitle"], cta_label=spec["cta"],
            theme=spec["theme"], sort_order=index, is_demo=True,
        )
        if "product" in spec:
            banner.link_type = Banner.LinkType.PRODUCT
            banner.product = products[spec["product"]]
        elif "category" in spec:
            banner.link_type = Banner.LinkType.CATEGORY
            banner.category = categories[spec["category"]]
        kind, color = spec["art"]
        main, _, _ = process_image(_image_file(kind, color, seed=90 + index), max_side=1400, thumb_side=None)
        banner.image.save(main.name, main, save=False)
        banner.save()
