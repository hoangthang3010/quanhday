from io import BytesIO
from pathlib import Path
import uuid

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings

MAX_BUSINESS_IMAGE_BYTES = 8 * 1024 * 1024
MAX_BUSINESS_IMAGE_PIXELS = 12_000_000
MAX_BUSINESS_IMAGES = 5
MAX_BUSINESS_IMAGE_TOTAL_BYTES = 20 * 1024 * 1024


class InvalidBusinessImageError(ValueError):
    pass


def store_business_image(content: bytes, alt_text: str | None, sort_order: int) -> dict[str, object]:
    try:
        with Image.open(BytesIO(content)) as source:
            if source.format not in {"JPEG", "PNG", "WEBP"}:
                raise InvalidBusinessImageError(
                    "Ảnh cửa hàng phải có định dạng JPEG, PNG hoặc WebP."
                )
            if source.width * source.height > MAX_BUSINESS_IMAGE_PIXELS:
                raise InvalidBusinessImageError("Kích thước ảnh cửa hàng quá lớn.")
            source.verify()
        with Image.open(BytesIO(content)) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((2000, 2000), Image.Resampling.LANCZOS)
            output = BytesIO()
            image.save(output, format="WEBP", quality=85, method=6)
    except InvalidBusinessImageError:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise InvalidBusinessImageError("Tệp tải lên không phải ảnh hợp lệ.") from error

    media_id = uuid.uuid4()
    media_path = settings.media_storage_path / f"{media_id.hex}.webp"
    settings.media_storage_path.mkdir(parents=True, exist_ok=True)
    temporary_path = media_path.with_suffix(".tmp")
    try:
        temporary_path.write_bytes(output.getvalue())
        temporary_path.replace(media_path)
    except OSError:
        temporary_path.unlink(missing_ok=True)
        raise
    return {
        "id": str(media_id),
        "image_url": f"{settings.api_v1_prefix}/media/{media_id}",
        "alt_text": (alt_text or "").strip()[:300] or None,
        "sort_order": sort_order,
    }


def get_business_media_path(media_id: uuid.UUID) -> Path:
    return settings.media_storage_path / f"{media_id.hex}.webp"


def delete_business_media(media_ids: list[str]) -> None:
    for media_id in media_ids:
        try:
            parsed_id = uuid.UUID(media_id)
        except ValueError:
            continue
        get_business_media_path(parsed_id).unlink(missing_ok=True)
