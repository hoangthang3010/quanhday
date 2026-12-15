from io import BytesIO

import pytest
from PIL import Image
from fastapi.testclient import TestClient

from app.main import app
from app.routers import public
from app.services import menu_ocr
from app.services.menu_ocr import (
    InvalidMenuImageError,
    extract_menu_from_image,
    parse_menu_data,
    parse_menu_text,
)

client = TestClient(app)


def make_ocr_data(lines: list[tuple[str, int, int]]) -> dict[str, list]:
    words: dict[str, list] = {
        "text": [],
        "conf": [],
        "left": [],
        "top": [],
        "width": [],
        "height": [],
    }
    for text, left, top in lines:
        for token in text.split():
            width = max(8, len(token) * 8)
            words["text"].append(token)
            words["conf"].append("95")
            words["left"].append(left)
            words["top"].append(top)
            words["width"].append(width)
            words["height"].append(18)
            left += width + 4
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
    image_buffer = BytesIO()
    Image.new("RGB", (4, 4), "white").save(image_buffer, format="PNG")
    recognized = {
        "name": "Bếp Nhà",
        "address": None,
        "phone": None,
        "menu": [{"name": "Phở bò", "category_name": "Món chính", "price": 55000}],
    }
    monkeypatch.setattr(public, "extract_menu_from_image", lambda _content: recognized)

    response = client.post(
        "/api/v1/menu-ocr",
        files={"image": ("menu.png", image_buffer.getvalue(), "image/png")},
    )

    assert response.status_code == 200
    assert response.json() == recognized


def test_extract_menu_from_image_runs_vietnamese_ocr(monkeypatch):
    image_buffer = BytesIO()
    Image.new("RGB", (768, 1088), "white").save(image_buffer, format="PNG")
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
        ]
    )
    monkeypatch.setattr(
        menu_ocr.pytesseract,
        "image_to_data",
        lambda _image, **_kwargs: data,
    )

    result = extract_menu_from_image(image_buffer.getvalue())

    assert result["name"] == "Bếp Nhà"
    assert result["address"] == "12 Đường Hoa"
    assert result["phone"] == "0981234567"
    assert result["menu"] == [
        {"name": "Gỏi cuốn tôm thịt", "category_name": "MÓN KHAI VỊ", "price": 120000},
        {"name": "Phở bò truyền thống", "category_name": "MÓN CHÍNH", "price": 220000},
        {"name": "Bò tái chanh", "category_name": "MÓN KHAI VỊ", "price": 180000},
        {"name": "Bún chả Hà Nội", "category_name": "MÓN CHÍNH", "price": 200000},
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


def test_extract_menu_from_image_rejects_non_image_data():
    with pytest.raises(InvalidMenuImageError, match="không phải ảnh hợp lệ"):
        extract_menu_from_image(b"not an image")
