import os

from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import Role, User


class Command(BaseCommand):
    help = "Create the first SUPERADMIN from DJANGO_SUPERADMIN_USERNAME / DJANGO_SUPERADMIN_PASSWORD if missing."

    def handle(self, *args, **options):
        username = os.environ.get("DJANGO_SUPERADMIN_USERNAME", "").strip()
        password = os.environ.get("DJANGO_SUPERADMIN_PASSWORD", "")
        if not username or not password:
            self.stdout.write("DJANGO_SUPERADMIN_USERNAME/PASSWORD not set; skipping.")
            return
        if User.objects.filter(username=username).exists():
            self.stdout.write(f"User '{username}' already exists; nothing changed.")
            return
        if len(password) < 10:
            raise CommandError("DJANGO_SUPERADMIN_PASSWORD must be at least 10 characters.")
        User.objects.create_superuser(username=username, password=password, role=Role.SUPERADMIN)
        self.stdout.write(self.style.SUCCESS(f"Superadmin '{username}' created."))
