import re
import unicodedata
from dataclasses import dataclass
from io import BytesIO
from statistics import median
from typing import Optional, TypedDict

import pytesseract
from PIL import Image, ImageFilter, ImageOps, ImageStat, UnidentifiedImageError
from pytesseract import Output

from app.services.menu_vocabulary import SERVICE_NAME_BANK, correct_service_name

MAX_IMAGE_PIXELS = 12_000_000
MIN_MENU_SHARPNESS = 800
PHONE_PATTERN = re.compile(r"(?<!\d)(?:\+?84|0)(?:[\s().-]*\d){8,10}(?!\d)")
PRICE_PATTERN = re.compile(
    r"(?<!\d)(\d{1,3}(?:[.,]\d{3})+|\d{1,6})\s*(k\b|nghìn\b|ngàn\b|vnd\b|đồng\b|đ\b|₫)?",
    re.IGNORECASE,
)
MENU_HEADINGS = {
    "menu",
    "special menu",
    "thuc don",
    "bang gia",
    "danh sach mon",
}
CATEGORY_HINTS = (
    "mon khai vi",
    "mon chinh",
    "mon dac san",
    "trang mieng",
    "do uong",
    "appetizer",
    "main course",
    "dessert",
    "beverage",
    "drink",
    "starter",
)
NAME_LABELS = ("ten quan", "nha hang", "restaurant")
ADDRESS_LABELS = ("dia chi", "address", "d/c", "dc")
ADDRESS_HINTS = ("vinhomes", "ocean park", "gia lam", "ha noi")
STREET_ADDRESS_PATTERN = re.compile(r"\b\d+[a-z]?(?:\.\d+)?\s+(?:duong|ngo|ngach|toa|tang)\b")


class OcrData(TypedDict):
    text: list[str]
    conf: list[str]
    left: list[int]
    top: list[int]
    width: list[int]
    height: list[int]


@dataclass(frozen=True)
class OcrWord:
    text: str
    left: int
    top: int
    width: int
    height: int

    @property
    def center_x(self) -> float:
        return self.left + self.width / 2

    @property
    def center_y(self) -> float:
        return self.top + self.height / 2


class InvalidMenuImageError(ValueError):
    pass


def _fold(value: str) -> str:
    normalized = unicodedata.normalize("NFD", value)
    folded = "".join(char for char in normalized if unicodedata.category(char) != "Mn").lower()
    return folded.replace("đ", "d")


def _label_value(lines: list[str], labels: tuple[str, ...]) -> Optional[str]:
    for line in lines:
        folded = _fold(line)
        for label in labels:
            if folded.startswith(label):
                value = line[len(label) :].lstrip(" :-–—")
                if value:
                    return value[:200].strip()
    return None


def _has_label(line: str, labels: tuple[str, ...]) -> bool:
    folded = _fold(line)
    return any(folded.startswith(label) for label in labels)


def _phone(lines: list[str]) -> Optional[str]:
    for line in lines:
        match = PHONE_PATTERN.search(line)
        if match:
            number = re.sub(r"\D", "", match.group())
            if number.startswith("84"):
                number = "0" + number[2:]
            return number
    return None


def _explicit_price_match(line: str) -> Optional[re.Match[str]]:
    return next(
        (
            match
            for match in reversed(list(PRICE_PATTERN.finditer(line)))
            if match.group(2)
            or "." in match.group(1)
            or "," in match.group(1)
            or int(match.group(1)) >= 1000
        ),
        None,
    )


def _address(lines: list[str]) -> Optional[str]:
    labelled = _label_value(lines, ADDRESS_LABELS)
    if labelled is not None:
        return labelled
    for line in lines:
        folded = _fold(line)
        if (
            len(line) <= 200
            and _explicit_price_match(line) is None
            and (
                any(hint in folded for hint in ADDRESS_HINTS)
                or STREET_ADDRESS_PATTERN.search(folded)
            )
        ):
            return line
    return None


def _parse_price(match: re.Match[str]) -> int:
    digits = int(re.sub(r"[.,]", "", match.group(1)))
    suffix = _fold(match.group(2) or "")
    if suffix == "k" and digits < 1000:
        digits *= 1000
    return digits


def _price_value(text: str) -> Optional[int]:
    match = PRICE_PATTERN.fullmatch(text.strip(".,;:()[]"))
    if match is None or not (
        match.group(2)
        or "." in match.group(1)
        or "," in match.group(1)
        or int(match.group(1)) >= 1000
    ):
        return None
    return _parse_price(match)


def _is_category_heading(line: str) -> bool:
    folded = _fold(line).strip(" .:-")
    return any(hint in folded for hint in CATEGORY_HINTS)


def parse_menu_text(text: str) -> dict[str, object]:
    lines = [line.strip(" \t|•·") for line in text.splitlines()]
    lines = [line for line in lines if line]
    name = _label_value(lines, NAME_LABELS)
    if name is None:
        for line in lines:
            folded = _fold(line).strip(" .:-")
            if folded in MENU_HEADINGS or "menu" in folded:
                continue
            if _is_category_heading(line) or _explicit_price_match(line):
                break
            if PHONE_PATTERN.search(line) or _has_label(line, ADDRESS_LABELS):
                continue
            if len(line) <= 200:
                name = line
                break

    address = _address([line for line in lines if line != name])
    phone = _phone(lines)
    menu: list[dict[str, object]] = []
    current_category: Optional[str] = None

    for line in lines:
        if (
            PHONE_PATTERN.search(line)
            or _has_label(line, NAME_LABELS)
            or _has_label(line, ADDRESS_LABELS)
            or line == name
            or line == address
        ):
            continue
        price_match = _explicit_price_match(line)
        if price_match is None:
            if (
                len(line) <= 120
                and line.upper() == line
                and any(char.isalpha() for char in line)
                and _fold(line).strip(" .:-") not in MENU_HEADINGS
            ):
                current_category = line[:120]
            elif current_category and len(line) <= 200:
                menu.append(
                    {
                        "name": line[:200],
                        "category_name": current_category,
                        "price": None,
                    }
                )
                if len(menu) >= 500:
                    break
            continue

        name_part = line[: price_match.start()].rstrip(" :-–—.")
        name_part = re.sub(r"^[\W_]+|[\W_]+$", "", name_part)
        if not name_part:
            continue
        menu.append(
            {
                "name": name_part[:200],
                "category_name": current_category,
                "price": _parse_price(price_match),
            }
        )
        if len(menu) >= 500:
            break

    return {
        "name": name,
        "address": address,
        "phone": phone,
        "menu": menu,
    }


def _words_from_data(data: OcrData) -> list[OcrWord]:
    words = []
    for index, text in enumerate(data["text"]):
        text = text.strip()
        if not text or float(data["conf"][index]) < 0:
            continue
        words.append(
            OcrWord(
                text=text,
                left=data["left"][index],
                top=data["top"][index],
                width=data["width"][index],
                height=data["height"][index],
            )
        )
    return words


def _row_center_y(row: list[OcrWord]) -> float:
    return median(word.center_y for word in row)


def _group_words_by_row(words: list[OcrWord]) -> list[list[OcrWord]]:
    rows: list[list[OcrWord]] = []
    for word in sorted(words, key=lambda item: (item.center_y, item.left)):
        matches = [
            row
            for row in rows
            if abs(_row_center_y(row) - word.center_y)
            <= max(3, min(word.height, median(item.height for item in row)) * 0.55)
        ]
        if matches:
            nearest = min(matches, key=lambda row: abs(_row_center_y(row) - word.center_y))
            nearest.append(word)
        else:
            rows.append([word])
    return sorted(rows, key=_row_center_y)


def _has_two_column_headers(
    rows: list[list[OcrWord]], image_width: int, image_height: int
) -> bool:
    for row in rows:
        sorted_words = sorted(row, key=lambda item: item.left)
        text = " ".join(word.text for word in sorted_words)
        if (
            _row_center_y(row) < image_height * 0.25
            or not _is_category_heading(text)
        ):
            continue
        if any(
            right.left - (left.left + left.width) >= image_width * 0.1
            for left, right in zip(sorted_words, sorted_words[1:])
        ):
            return True
    return False


def _detect_column_divider(
    words: list[OcrWord], image_width: int, image_height: int
) -> Optional[int]:
    rows = _group_words_by_row(words)
    has_two_column_headers = _has_two_column_headers(rows, image_width, image_height)
    price_centers = sorted(
        word.center_x for word in words if _price_value(word.text) is not None
    )
    if len(price_centers) < 4 and not has_two_column_headers:
        return None
    gaps = (
        [
            (price_centers[index + 1] - price_centers[index], index)
            for index in range(1, len(price_centers) - 2)
        ]
        if len(price_centers) >= 4
        else []
    )
    largest_gap, _ = max(gaps, default=(0, 0))
    if largest_gap < image_width * 0.2 and not has_two_column_headers:
        return None
    return image_width // 2


def _columns(row: list[OcrWord], divider: Optional[int]) -> list[list[OcrWord]]:
    if divider is None:
        return [row]
    return [
        [word for word in row if word.center_x < divider],
        [word for word in row if word.center_x >= divider],
    ]


def _heading_text(words: list[OcrWord]) -> Optional[str]:
    text = " ".join(word.text for word in sorted(words, key=lambda item: item.left))
    letters = [char for char in text if char.isalpha()]
    if not letters or not all(char.isupper() for char in letters):
        return None
    if any(_price_value(word.text) is not None for word in words):
        return None
    if any(heading in _fold(text) for heading in MENU_HEADINGS):
        return None
    return text


def _item_name(
    words: list[OcrWord],
    price_word: OcrWord,
    service_names: tuple[str, ...],
) -> Optional[str]:
    name = " ".join(
        word.text
        for word in sorted(words, key=lambda item: item.left)
        if word.center_x < price_word.left
        and _price_value(word.text) is None
    )
    name = re.sub(r"^\s*\d{1,2}\s*[.)-]?\s*", "", name)
    name = re.sub(r"^[\W_]+|[\W_]+$", "", name).strip()
    return correct_service_name(name[:200], service_names) or None


def _unpriced_item_name(
    words: list[OcrWord],
    service_names: tuple[str, ...],
) -> Optional[str]:
    name = " ".join(word.text for word in sorted(words, key=lambda item: item.left))
    name = re.sub(r"^\s*\d{1,2}\s*[.)-]?\s*", "", name)
    name = re.sub(r"^[\W_]+|[\W_]+$", "", name).strip()
    name = name[:200]
    corrected = correct_service_name(name, service_names)
    if corrected.casefold() in {term.casefold() for term in service_names}:
        return corrected
    return name or None


def parse_menu_data(
    data: OcrData,
    image_width: int,
    image_height: int,
    service_names: tuple[str, ...] = SERVICE_NAME_BANK,
) -> dict[str, object]:
    words = _words_from_data(data)
    if not words:
        raise InvalidMenuImageError("Không nhận diện được chữ trong ảnh menu.")

    rows = _group_words_by_row(words)
    text = "\n".join(
        " ".join(word.text for word in sorted(row, key=lambda item: item.left))
        for row in rows
    )
    details = parse_menu_text(text)
    divider = _detect_column_divider(words, image_width, image_height)
    categories: list[Optional[str]] = [None, None]
    last_item_y: list[Optional[float]] = [None, None]
    last_item_left: list[Optional[int]] = [None, None]
    menu: list[dict[str, object]] = []

    for row in rows:
        row_y = _row_center_y(row)
        for column_index, column_words in enumerate(_columns(row, divider)):
            if not column_words:
                continue
            heading = _heading_text(column_words)
            if heading is not None and row_y >= image_height * 0.25:
                is_global_heading = (
                    divider is not None
                    and row_y >= image_height * 0.72
                    and all(item_y is not None and row_y > item_y for item_y in last_item_y)
                )
                if is_global_heading:
                    categories = [heading, heading]
                else:
                    categories[column_index] = heading
                continue

            # Prices anchor item rows; smaller translation subtitles below them are ignored.
            price_words = [
                (word, _price_value(word.text))
                for word in column_words
                if _price_value(word.text) is not None
            ]
            for price_word, price in price_words:
                name = _item_name(column_words, price_word, service_names)
                if not name or price is None:
                    continue
                menu.append(
                    {
                        "name": name,
                        "category_name": categories[column_index],
                        "price": price,
                    }
                )
                last_item_y[column_index] = row_y
                last_item_left[column_index] = min(word.left for word in column_words)
                if len(menu) >= 500:
                    break
            if price_words:
                continue

            if categories[column_index] is None:
                continue
            name = _unpriced_item_name(column_words, service_names)
            if not name:
                continue
            row_height = median(word.height for word in column_words)
            row_left = min(word.left for word in column_words)
            previous_item_y = last_item_y[column_index]
            previous_item_left = last_item_left[column_index]
            if (
                previous_item_y is not None
                and previous_item_left is not None
                and row_y - previous_item_y <= row_height * 2
                and row_left >= previous_item_left + 8
            ):
                continue
            menu.append(
                {
                    "name": name,
                    "category_name": categories[column_index],
                    "price": None,
                }
            )
            last_item_y[column_index] = row_y
            last_item_left[column_index] = row_left
            if len(menu) >= 500:
                break
        if len(menu) >= 500:
            break

    details["menu"] = menu
    return details


def _prepare_image(image: Image.Image) -> Image.Image:
    prepared = ImageOps.autocontrast(ImageOps.grayscale(image), cutoff=1)
    prepared = prepared.filter(ImageFilter.UnsharpMask(radius=1, percent=150, threshold=3))
    if max(prepared.size) < 1800:
        prepared = prepared.resize(
            (prepared.width * 2, prepared.height * 2),
            Image.Resampling.LANCZOS,
        )
    return prepared


def _sharpness_score(image: Image.Image) -> float:
    edges = ImageOps.grayscale(image).filter(ImageFilter.FIND_EDGES)
    columns = min(4, image.width)
    rows = min(4, image.height)
    return max(
        ImageStat.Stat(
            edges.crop(
                (
                    column * image.width // columns,
                    row * image.height // rows,
                    (column + 1) * image.width // columns,
                    (row + 1) * image.height // rows,
                )
            )
        ).var[0]
        for row in range(rows)
        for column in range(columns)
    )


def _validate_image_sharpness(image: Image.Image) -> None:
    if _sharpness_score(image) < MIN_MENU_SHARPNESS:
        raise InvalidMenuImageError(
            "Ảnh menu bị mờ hoặc chữ quá nhỏ, quá nhạt nên không thể nhận diện. "
            "Hãy chụp lại rõ nét; menu dài có thể chụp thành nhiều ảnh từng phần."
        )


def _mean_confidence(data: OcrData) -> float:
    confidences = [
        float(confidence)
        for text, confidence in zip(data["text"], data["conf"])
        if text.strip() and float(confidence) >= 0
    ]
    return sum(confidences) / len(confidences) if confidences else 0


def _ocr_score(data: OcrData, result: dict[str, object]) -> float:
    menu = result["menu"]
    item_count = len(menu) if isinstance(menu, list) else 0
    return _mean_confidence(data) + min(item_count, 20) * 2


def _recognize_menu(image: Image.Image, config: str) -> OcrData:
    return pytesseract.image_to_data(
        image,
        lang="vie+eng",
        config=config,
        output_type=Output.DICT,
    )


def extract_menu_from_image(
    content: bytes,
    service_names: tuple[str, ...] = SERVICE_NAME_BANK,
) -> dict[str, object]:
    try:
        with Image.open(BytesIO(content)) as source:
            if source.format not in {"JPEG", "PNG", "WEBP"}:
                raise InvalidMenuImageError("Ảnh phải có định dạng JPEG, PNG hoặc WebP.")
            if source.width * source.height > MAX_IMAGE_PIXELS:
                raise InvalidMenuImageError("Kích thước ảnh menu quá lớn.")
            source.verify()
        with Image.open(BytesIO(content)) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise InvalidMenuImageError("Tệp tải lên không phải ảnh hợp lệ.") from error

    _validate_image_sharpness(image)
    prepared = _prepare_image(image)
    primary_data = _recognize_menu(prepared, "--oem 1 --psm 6")
    result = parse_menu_data(primary_data, prepared.width, prepared.height, service_names)
    if _mean_confidence(primary_data) >= 80 and result["menu"]:
        return result

    alternate_data = _recognize_menu(prepared, "--oem 1 --psm 11")
    if not _words_from_data(alternate_data):
        return result
    alternate_result = parse_menu_data(
        alternate_data, prepared.width, prepared.height, service_names
    )
    return (
        alternate_result
        if _ocr_score(alternate_data, alternate_result) > _ocr_score(primary_data, result)
        else result
    )
