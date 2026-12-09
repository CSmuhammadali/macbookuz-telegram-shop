from django.core.management.base import BaseCommand
from django.db import transaction

from apps.catalog.models import Product
from apps.promotions.models import Banner


class Command(BaseCommand):
    help = "Delete demo products and banners (is_demo=True). Real data is never touched."

    @transaction.atomic
    def handle(self, *args, **options):
        products = Product.objects.filter(is_demo=True)
        count = products.count()
        for product in products:
            for image in product.images.all():
                image.delete()
            product.delete()
        banners = Banner.objects.filter(is_demo=True)
        banner_count = banners.count()
        for banner in banners:
            if banner.image:
                banner.image.delete(save=False)
            banner.delete()
        self.stdout.write(self.style.SUCCESS(f"Deleted {count} demo products and {banner_count} demo banners."))
