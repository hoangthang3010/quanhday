from io import BytesIO

import pytest
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from fastapi.testclient import TestClient

from app.db.session import get_session
from app.main import app
from app.routers import public
from app.services import menu_ocr
from app.services.menu_ocr import (
    InvalidMenuImageError,
    extract_menu_from_image,
    parse_menu_data,
    parse_menu_text,
)
from app.services.menu_vocabulary import correct_service_name

client = TestClient(app)


@pytest.mark.parametrize(
    ("recognized", "expected"),
    [
        ("Phở bò truuền thống", "Phở bò truyền thống"),
        ("Chả gid truyén thống", "Chả giò truyền thống"),
        ("Bo tdi chanh", "Bò tái chanh"),
        ("Bánh xèo miền Tay", "Bánh xèo miền Tây"),
        ("Xôi xoòi", "Xôi xoài"),
        ("Trà đào cam sa", "Trà đào cam sả"),
    ],
)
def test_vocabulary_corrects_common_menu_ocr_errors(recognized, expected):
    assert correct_service_name(recognized) == expected


@pytest.mark.parametrize(
    ("recognized", "expected"),
    [
        ("truuền", "truyền"),
        ("tdi", "tái"),
        ("truuền,", "truyền,"),
    ],
)
def test_vocabulary_corrects_individual_words(recognized, expected):
    assert correct_service_name(recognized) == expected


def test_vocabulary_does_not_guess_ambiguous_individual_words():
    assert correct_service_name("gid") == "gid"


def make_menu_image(blur_radius: float = 0) -> bytes:
    image = Image.new("RGB", (768, 1088), "white")
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default()
    for row in range(18):
        draw.text(
            (40, 30 + row * 40),
            "Pho bo Goi cuon tom thit 120000d",
            font=font,
            fill="black",
        )
    if blur_radius:
        image = image.filter(ImageFilter.GaussianBlur(blur_radius))
    image_buffer = BytesIO()
    image.save(image_buffer, format="PNG")
    return image_buffer.getvalue()


def make_ocr_data(
    lines: list[tuple[str, int, int]],
    scale: int = 1,
    confidence: str = "95",
) -> dict[str, list]:
    words: dict[str, list] = {
        "text": [],
        "conf": [],
        "left": [],
        "top": [],
        "width": [],
        "height": [],
    }
    for text, left, top in lines:
        left *= scale
        top *= scale
        for token in text.split():
            width = max(8, len(token) * 8) * scale
            words["text"].append(token)
            words["conf"].append(confidence)
            words["left"].append(left)
            words["top"].append(top)
            words["width"].append(width)
            words["height"].append(18 * scale)
            left += width + 4 * scale
    return words


def test_parse_menu_text_extracts_business_details_items_and_categories():
    result = parse_menu_text(
        "\n".join(
            [
                "Nhà hàng: Bếp Nhà",
                "Địa chỉ: 12 Đường Hoa, Gia Lâm",
                "Hotline: 0981 234 567",
                "MÓN CHÍNH",
                "Phở bò | 55.000đ",
                "Canh rau",
                "ĐỒ UỐNG",
                "Trà đào 35k",
                "Combo 1 | 45k",
            ]
        )
    )

    assert result == {
        "name": "Bếp Nhà",
        "address": "12 Đường Hoa, Gia Lâm",
        "phone": "0981234567",
        "menu": [
            {"name": "Phở bò", "category_name": "MÓN CHÍNH", "price": 55000},
            {"name": "Canh rau", "category_name": "MÓN CHÍNH", "price": None},
            {"name": "Trà đào", "category_name": "ĐỒ UỐNG", "price": 35000},
            {"name": "Combo 1", "category_name": "ĐỒ UỐNG", "price": 45000},
        ],
    }


def test_parse_menu_text_detects_unlabelled_vietnamese_address():
    result = parse_menu_text(
        "BẾP NHÀ\n12 Đường Hoa, Gia Lâm\nMÓN CHÍNH\nPhở bò 55.000đ"
    )

    assert result["name"] == "BẾP NHÀ"
    assert result["address"] == "12 Đường Hoa, Gia Lâm"
    assert result["menu"] == [
        {"name": "Phở bò", "category_name": "MÓN CHÍNH", "price": 55000}
    ]


def test_menu_ocr_endpoint_returns_recognized_values(monkeypatch):
    recognized = {
        "name": "Bếp Nhà",
        "address": None,
        "phone": None,
        "menu": [{"name": "Phở bò", "category_name": "Món chính", "price": 55000}],
    }
    class FakeSession:
        async def scalars(self, _statement):
            return ["bún cá chấm"]

    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: FakeSession())
    monkeypatch.setattr(
        public,
        "extract_menu_from_image",
        lambda _content, service_names: (
            recognized if service_names == ("bún cá chấm",) else pytest.fail("Custom OCR bank missing")
        ),
    )

    response = client.post(
        "/api/v1/menu-ocr",
        files={"image": ("menu.png", make_menu_image(), "image/png")},
    )

    assert response.status_code == 200
    assert response.json() == recognized


def test_menu_ocr_endpoint_reports_blurry_image(monkeypatch):
    class FakeSession:
        async def scalars(self, _statement):
            return []

    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: FakeSession())

    def reject_blurry_image(_content, _service_names):
        raise InvalidMenuImageError("Ảnh menu quá mờ, không thể nhận diện.")

    monkeypatch.setattr(public, "extract_menu_from_image", reject_blurry_image)

    response = client.post(
        "/api/v1/menu-ocr",
        files={"image": ("menu.png", make_menu_image(), "image/png")},
    )

    assert response.status_code == 422
    assert "Ảnh menu quá mờ" in response.json()["detail"]


def test_extract_menu_from_image_runs_vietnamese_ocr(monkeypatch):
    data = make_ocr_data(
        [
            ("SPECIAL MENU", 52, 80),
            ("Tên quán: Bếp Nhà", 52, 320),
            ("Địa chỉ: 12 Đường Hoa", 52, 345),
            ("Điện thoại: 0981234567", 52, 370),
            ("MÓN KHAI VỊ", 52, 390),
            ("MÓN CHÍNH", 422, 390),
            ("1. Gỏi cuốn tôm thịt", 52, 440),
            ("120K", 292, 440),
            ("Fresh Spring Rolls with Shrimp Pork", 74, 466),
            ("3. Bò tái chanh", 52, 535),
            ("180K", 292, 535),
            ("Beef Carpaccio with Lime Lemongrass", 74, 561),
            ("4. Phở bò truyền thống", 422, 440),
            ("220K", 662, 440),
            ("Signature Beef Pho", 444, 466),
            ("5. Bún chả Hà Nội", 422, 535),
            ("200K", 662, 535),
            ("Grilled Pork with Vermicelli", 444, 561),
        ],
        scale=2,
    )
    configs: list[str] = []

    def recognize(image, **kwargs):
        assert image.mode == "L"
        assert image.size == (1536, 2176)
        configs.append(kwargs["config"])
        return data

    monkeypatch.setattr(
        menu_ocr.pytesseract,
        "image_to_data",
        recognize,
    )

    result = extract_menu_from_image(make_menu_image())

    assert result["name"] == "Bếp Nhà"
    assert result["address"] == "12 Đường Hoa"
    assert result["phone"] == "0981234567"
    assert result["menu"] == [
        {"name": "Gỏi cuốn tôm thịt", "category_name": "MÓN KHAI VỊ", "price": 120000},
        {"name": "Phở bò truyền thống", "category_name": "MÓN CHÍNH", "price": 220000},
        {"name": "Bò tái chanh", "category_name": "MÓN KHAI VỊ", "price": 180000},
        {"name": "Bún chả Hà Nội", "category_name": "MÓN CHÍNH", "price": 200000},
    ]
    assert configs == ["--oem 1 --psm 6"]


def test_extract_menu_from_image_uses_alternate_segmentation_for_low_confidence(
    monkeypatch,
):
    low_confidence_lines = [
        ("MÓN CHÍNH", 52, 390),
        ("Pho bo truyen thong", 52, 440),
        ("220K", 292, 440),
    ]
    high_confidence_lines = [
        ("MÓN CHÍNH", 52, 390),
        ("Phở bò truyền thống", 52, 440),
        ("220K", 292, 440),
    ]
    candidates = iter(
        [
            make_ocr_data(low_confidence_lines, scale=2, confidence="40"),
            make_ocr_data(high_confidence_lines, scale=2, confidence="95"),
        ]
    )
    configs: list[str] = []
    monkeypatch.setattr(
        menu_ocr.pytesseract,
        "image_to_data",
        lambda _image, **kwargs: (
            configs.append(kwargs["config"]) or next(candidates)
        ),
    )

    result = extract_menu_from_image(make_menu_image())

    assert configs == ["--oem 1 --psm 6", "--oem 1 --psm 11"]
    assert result["menu"] == [
        {"name": "Phở bò truyền thống", "category_name": "MÓN CHÍNH", "price": 220000}
    ]


def test_parse_menu_data_detects_two_columns_with_few_items():
    data = make_ocr_data(
        [
            ("MÓN KHAI VỊ", 52, 390),
            ("MÓN CHÍNH", 422, 390),
            ("Gỏi cuốn tôm thịt", 52, 440),
            ("120K", 292, 440),
            ("Phở bò truyền thống", 422, 440),
            ("220K", 662, 440),
        ]
    )

    result = parse_menu_data(data, image_width=768, image_height=1088)

    assert result["menu"] == [
        {"name": "Gỏi cuốn tôm thịt", "category_name": "MÓN KHAI VỊ", "price": 120000},
        {"name": "Phở bò truyền thống", "category_name": "MÓN CHÍNH", "price": 220000},
    ]


def test_parse_menu_data_keeps_unpriced_items_and_skips_translation_subtitles():
    data = make_ocr_data(
        [
            ("MÓN CHÍNH", 52, 390),
            ("Canh rau", 52, 440),
            ("Vegetable soup", 74, 466),
            ("Phở bò", 52, 535),
            ("55K", 292, 535),
        ]
    )

    result = parse_menu_data(data, image_width=768, image_height=1088)

    assert result["menu"] == [
        {"name": "Canh rau", "category_name": "MÓN CHÍNH", "price": None},
        {"name": "Phở bò", "category_name": "MÓN CHÍNH", "price": 55000},
    ]


def test_extract_menu_from_image_rejects_non_image_data():
    with pytest.raises(InvalidMenuImageError, match="không phải ảnh hợp lệ"):
        extract_menu_from_image(b"not an image")


def test_extract_menu_from_image_rejects_blurry_image_before_ocr(monkeypatch):
    monkeypatch.setattr(
        menu_ocr.pytesseract,
        "image_to_data",
        lambda *_args, **_kwargs: pytest.fail("OCR must not run for blurry images"),
    )

    with pytest.raises(InvalidMenuImageError, match="Ảnh menu bị mờ"):
        extract_menu_from_image(make_menu_image(blur_radius=2))
