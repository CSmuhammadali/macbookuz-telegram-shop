from django.db import connection
from rest_framework.response import Response
from rest_framework.views import APIView

from .api import PublicMixin
from .i18n import get_language, localized
from .models import StoreSettings


class HealthView(PublicMixin, APIView):
    throttle_classes: list = []

    def get(self, request):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        return Response({"status": "ok"})


class StoreInfoView(PublicMixin, APIView):
    """Public store information shown in the Mini App."""

    def get(self, request):
        lang = get_language(request)
        s = StoreSettings.load()
        return Response(
            {
                "store_name": s.store_name,
                "tagline": localized(s, "tagline", lang),
                "phone": s.phone,
                "phone_secondary": s.phone_secondary,
                "support_username": s.support_username,
                "email": s.email,
                "instagram_url": s.instagram_url,
                "address": localized(s, "address", lang),
                "map_url": s.map_url,
                "working_hours": s.working_hours,
                "delivery_enabled": s.delivery_enabled,
                "pickup_enabled": s.pickup_enabled,
                "delivery_fee": s.delivery_fee,
                "delivery_info": localized(s, "delivery_info", lang),
                "pickup_info": localized(s, "pickup_info", lang),
                "warranty_info": localized(s, "warranty_info", lang),
                "currency_code": s.currency_code,
                "currency_label": localized(s, "currency_label", lang),
                "max_quantity_per_item": s.max_quantity_per_item,
            }
        )
