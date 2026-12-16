from io import BytesIO
import uuid

import pytest
from PIL import Image

from app.core.config import settings
from app.services.business_media import (
    InvalidBusinessImageError,
    delete_business_media,
    get_business_media_path,
    store_business_image,
)


def image_bytes(image_format: str = "PNG") -> bytes:
    buffer = BytesIO()
    Image.new("RGB", (240, 160), "white").save(buffer, format=image_format)
    return buffer.getvalue()


def test_store_business_image_converts_to_webp_and_can_be_deleted(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "media_storage_path", tmp_path)

    image = store_business_image(image_bytes(), "Mặt tiền", 2)
    media_path = get_business_media_path(uuid.UUID(str(image["id"])))

    assert media_path.is_file()
    with Image.open(media_path) as stored:
        assert stored.format == "WEBP"
        assert stored.size == (240, 160)
    assert image["alt_text"] == "Mặt tiền"
    assert image["sort_order"] == 2

    delete_business_media([str(image["id"])])
    assert not media_path.exists()


def test_store_business_image_rejects_unsupported_format(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "media_storage_path", tmp_path)

    with pytest.raises(InvalidBusinessImageError, match="JPEG, PNG hoặc WebP"):
        store_business_image(image_bytes("GIF"), None, 0)
