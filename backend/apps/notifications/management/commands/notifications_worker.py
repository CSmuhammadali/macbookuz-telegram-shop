import logging
import signal
import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections

from apps.notifications.services import process_pending

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Deliver queued Telegram notifications (runs until stopped)."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true", help="Process one batch and exit")
        parser.add_argument("--interval", type=float, default=2.0)

    def handle(self, *args, once=False, interval=2.0, **options):
        if once:
            sent = process_pending()
            self.stdout.write(f"Processed {sent} notification(s)")
            return

        running = True

        def stop(*_):
            nonlocal running
            running = False

        signal.signal(signal.SIGTERM, stop)
        signal.signal(signal.SIGINT, stop)
        logger.info("Notification worker started")
        while running:
            close_old_connections()
            try:
                processed = process_pending()
            except Exception:  # keep the worker alive; the error is logged with traceback
                logger.exception("Notification batch failed")
                processed = 0
            if not processed:
                time.sleep(interval)
        logger.info("Notification worker stopped")
