"""Safe image upload processing.

Every upload is decoded with Pillow, size-checked, stripped of metadata and
re-encoded to WebP. The original bytes are never stored, so a file that only
pretends to be an image (or carries a payload) cannot reach the media folder.
"""

import io
import uuid

from django.conf import settings
from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError

from .exceptions import ServiceError

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_PIXELS = 40_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


def _encode(img: Image.Image, max_side: int, quality: int) -> bytes:
    copy = img.copy()
    copy.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    copy.save(buffer, format="WEBP", quality=quality, method=5)
    return buffer.getvalue()


def process_image(upload, *, max_side: int = 1600, thumb_side: int | None = 640, quality: int = 86):
    """Return (main ContentFile, thumb ContentFile | None, (width, height))."""
    if upload.size > settings.MAX_IMAGE_UPLOAD_BYTES:
        limit_mb = settings.MAX_IMAGE_UPLOAD_BYTES // (1024 * 1024)
        raise ServiceError("image_too_large", f"Rasm hajmi {limit_mb} MB dan oshmasligi kerak.")
    try:
        probe = Image.open(upload)
        if probe.format not in ALLOWED_FORMATS:
            raise ServiceError("image_format", "Faqat JPG, PNG yoki WEBP rasmlar qabul qilinadi.")
        probe.verify()
        upload.seek(0)
        img = Image.open(upload)
        img.load()
    except ServiceError:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError) as exc:
        raise ServiceError("image_invalid", "Rasm faylini o'qib bo'lmadi.") from exc

    img = ImageOps.exif_transpose(img)
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGBA" if "transparency" in img.info or img.mode in ("LA", "P") else "RGB")

    stem = uuid.uuid4().hex
    main = ContentFile(_encode(img, max_side, quality), name=f"{stem}.webp")
    thumb = ContentFile(_encode(img, thumb_side, quality - 4), name=f"{stem}_t.webp") if thumb_side else None
    return main, thumb, img.size
