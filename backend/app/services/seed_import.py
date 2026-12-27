import re
import math
from datetime import time
from typing import Any, Optional


MISSING_COORDINATES = {"", "n/a", "na", "-", "0,0", "0.0,0.0"}
SLUG_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
WEEKDAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
HOUR_GROUP_DAYS = {
    "daily": WEEKDAYS,
    "mon-fri": WEEKDAYS[:5],
    "sat-sun": WEEKDAYS[5:],
    "mon-sat": WEEKDAYS[:6],
    "mon-thu": WEEKDAYS[:4],
    "fri-sun": WEEKDAYS[4:],
}
OCEAN_PARK_BOUNDS = (20.9840728, 21.0047847, 105.9334479, 105.9628773)
CATEGORY_NAMES = {
    "quan-an": "Quán ăn",
    "cafe": "Cà phê",
    "nha-hang": "Nhà hàng",
    "tra-sua": "Trà sữa",
    "fast-food": "Đồ ăn nhanh",
    "bakery": "Tiệm bánh",
}
SERVICE_CATEGORY_GROUPS = (
    (
        "mua-sam",
        "Mua sắm",
        (
            ("sieu-thi", "Siêu thị"),
            ("tap-hoa", "Tạp hóa / Mini mart"),
            ("thuc-pham-sach", "Thực phẩm sạch / Chợ"),
            ("me-va-be", "Mẹ và bé"),
            ("thoi-trang", "Thời trang"),
            ("dien-may-dien-thoai", "Điện máy / Điện thoại"),
            ("nha-sach", "Nhà sách / Văn phòng phẩm"),
            ("hoa-qua-tang", "Hoa / Quà tặng"),
            ("noi-that-gia-dung", "Nội thất / Đồ gia dụng"),
        ),
    ),
    (
        "suc-khoe",
        "Sức khỏe",
        (
            ("hieu-thuoc", "Hiệu thuốc"),
            ("phong-kham", "Phòng khám"),
            ("nha-khoa", "Nha khoa"),
            ("mat-kinh", "Mắt kính"),
            ("vat-ly-tri-lieu", "Vật lý trị liệu"),
            ("xet-nghiem-tiem-chung", "Xét nghiệm / Tiêm chủng"),
        ),
    ),
    (
        "lam-dep",
        "Làm đẹp",
        (
            ("toc", "Tóc / Barber"),
            ("nail-mi", "Nail / Mi"),
            ("spa-massage", "Spa / Massage"),
            ("tham-my", "Thẩm mỹ / Skincare"),
            ("phun-xam", "Phun xăm"),
        ),
    ),
    (
        "thu-cung",
        "Thú cưng",
        (
            ("spa-pet", "Spa pet / Grooming"),
            ("thu-y", "Thú y"),
            ("pet-shop", "Pet shop"),
        ),
    ),
    (
        "sua-chua-nha-cua",
        "Sửa chữa & nhà cửa",
        (
            ("tho-dien-nuoc", "Thợ điện nước"),
            ("sua-dieu-hoa", "Sửa điều hòa"),
            ("sua-khoa", "Sửa khóa"),
            ("sua-do-gia-dung", "Sửa đồ gia dụng"),
            ("tho-moc-noi-that", "Thợ mộc / Nội thất"),
            ("ve-sinh-nha", "Vệ sinh nhà / Sofa / Nệm"),
            ("diet-con-trung", "Diệt côn trùng"),
            ("chuyen-nha", "Chuyển nhà"),
        ),
    ),
    (
        "giat-la-may-mac",
        "Giặt là & may mặc",
        (
            ("giat-la", "Giặt là / Giặt khô"),
            ("may-do-sua-quan-ao", "May đo / Sửa quần áo"),
            ("sua-giay-tui", "Sửa giày / Túi"),
        ),
    ),
    (
        "xe-co",
        "Xe cộ",
        (
            ("sua-xe-may", "Sửa xe máy"),
            ("gara-o-to", "Gara ô tô"),
            ("rua-xe", "Rửa xe"),
            ("thue-xe", "Thuê xe"),
        ),
    ),
    (
        "giao-duc",
        "Giáo dục",
        (
            ("mam-non", "Mầm non"),
            ("tieng-anh", "Trung tâm tiếng Anh"),
            ("hoc-them", "Học thêm / Luyện thi"),
            ("nang-khieu", "Năng khiếu"),
            ("gia-su", "Gia sư"),
        ),
    ),
    (
        "the-thao-giai-tri",
        "Thể thao & giải trí",
        (
            ("gym", "Gym"),
            ("yoga-pilates", "Yoga / Pilates"),
            ("be-boi", "Bể bơi"),
            ("san-the-thao", "Sân thể thao"),
            ("karaoke", "Karaoke"),
            ("bi-a", "Bi-a"),
            ("khu-vui-choi-tre-em", "Khu vui chơi trẻ em"),
        ),
    ),
    (
        "dich-vu-khac",
        "Dịch vụ khác",
        (
            ("ngan-hang-atm", "Ngân hàng / ATM"),
            ("buu-dien-chuyen-phat", "Bưu điện / Chuyển phát"),
            ("in-an-photo", "In ấn / Photo"),
            ("chup-anh", "Chụp ảnh"),
            ("bat-dong-san", "Bất động sản"),
            ("du-lich-ve", "Du lịch / Vé"),
        ),
    ),
)
LEGACY_COMING_SOON_CATEGORIES = ("spa", "pet-spa", "hair-salon", "entertainment")
SERVICE_MODES = {"dine_in", "takeaway", "delivery", "online_only"}


class SeedValidationError(ValueError):
    pass


def is_outside_ocean_park(lat: float, lng: float) -> bool:
    south, north, west, east = OCEAN_PARK_BOUNDS
    return not (south <= lat <= north and west <= lng <= east)


def _record_error(index: int, slug: str, message: str) -> SeedValidationError:
    return SeedValidationError(f"Bản ghi {index} (slug={slug!r}): {message}")


def parse_coordinates(lat_value: Any, lng_value: Any, index: int, slug: str) -> tuple[Optional[float], Optional[float]]:
    if lat_value is None and lng_value is None:
        return None, None
    if isinstance(lat_value, bool) or isinstance(lng_value, bool):
        raise _record_error(index, slug, "lat/lng không được là giá trị boolean.")

    lat_text = str(lat_value).strip().lower() if lat_value is not None else ""
    lng_text = str(lng_value).strip().lower() if lng_value is not None else ""
    if lat_text in MISSING_COORDINATES or lng_text in MISSING_COORDINATES:
        return None, None

    try:
        lat = float(lat_value)
        lng = float(lng_value)
    except (TypeError, ValueError):
        raise _record_error(index, slug, "lat/lng phải là số hoặc giá trị tọa độ rỗng được hỗ trợ.")

    if not math.isfinite(lat) or not math.isfinite(lng):
        raise _record_error(index, slug, "lat/lng phải là số hữu hạn.")
    if lat == 0 and lng == 0:
        return None, None
    if not -90 <= lat <= 90:
        raise _record_error(index, slug, f"lat={lat} ngoài phạm vi [-90, 90].")
    if not -180 <= lng <= 180:
        raise _record_error(index, slug, f"lng={lng} ngoài phạm vi [-180, 180].")
    return lat, lng


def _parse_time(value: Any, index: int, slug: str, day: str) -> time:
    if not isinstance(value, str) or not re.fullmatch(r"\d{2}:\d{2}", value):
        raise _record_error(index, slug, f"giờ {day} phải theo định dạng HH:MM.")
    try:
        return time.fromisoformat(value)
    except (TypeError, ValueError):
        raise _record_error(index, slug, f"giờ {day} phải theo định dạng HH:MM.")


def validate_record(raw: Any, index: int) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise _record_error(index, "", "mỗi phần tử JSON phải là object.")

    slug = str(raw.get("slug") or "").strip()
    if not slug or not SLUG_PATTERN.fullmatch(slug):
        raise _record_error(index, slug, "slug bắt buộc và chỉ gồm chữ thường, số, dấu gạch nối.")

    for field in ("name", "category", "area"):
        if not isinstance(raw.get(field), str) or not raw[field].strip():
            raise _record_error(index, slug, f"thiếu trường bắt buộc {field!r}.")

    category = raw["category"].strip()
    area = raw["area"].strip()
    if not SLUG_PATTERN.fullmatch(category):
        raise _record_error(index, slug, "category phải là slug chữ thường, số và dấu gạch nối.")
    if not SLUG_PATTERN.fullmatch(area):
        raise _record_error(index, slug, "area phải là slug chữ thường, số và dấu gạch nối.")
    lat, lng = parse_coordinates(raw.get("lat"), raw.get("lng"), index, slug)

    optional_text_fields = (
        "description",
        "address",
        "sub_area",
        "phone",
        "zalo",
        "facebook",
        "website",
    )
    for field in optional_text_fields:
        if raw.get(field) is not None and not isinstance(raw[field], str):
            raise _record_error(index, slug, f"{field} phải là chuỗi hoặc null.")

    price_level = raw.get("price_range")
    if price_level is not None:
        if isinstance(price_level, bool) or (
            isinstance(price_level, float) and not price_level.is_integer()
        ):
            raise _record_error(index, slug, "price_range phải là số nguyên từ 1 đến 4 hoặc null.")
        try:
            price_level = int(price_level)
        except (TypeError, ValueError):
            raise _record_error(index, slug, "price_range phải là số nguyên từ 1 đến 4 hoặc null.")
        if price_level not in range(1, 5):
            raise _record_error(index, slug, "price_range phải nằm trong khoảng 1 đến 4.")

    service_modes = raw.get("service_modes", [])
    if (
        not isinstance(service_modes, list)
        or any(not isinstance(mode, str) or mode not in SERVICE_MODES for mode in service_modes)
    ):
        raise _record_error(index, slug, "service_modes chỉ nhận dine_in, takeaway, delivery hoặc online_only.")
    if len(set(service_modes)) != len(service_modes):
        raise _record_error(index, slug, "service_modes không được có giá trị trùng.")
    if "online_only" in service_modes and len(service_modes) > 1:
        raise _record_error(index, slug, "online_only không thể kết hợp với hình thức phục vụ khác.")

    status = raw.get("status", "pending")
    if not isinstance(status, str) or status not in {"pending", "approved", "hidden"}:
        raise _record_error(index, slug, "status chỉ nhận pending, approved hoặc hidden.")

    hours = raw.get("hours")
    if hours is None:
        hours = {}
    if not isinstance(hours, dict):
        raise _record_error(index, slug, "hours phải là object theo thứ/ngày.")
    grouped_hours = {}
    for group, days in HOUR_GROUP_DAYS.items():
        interval = hours.get(group)
        if interval is None:
            continue
        if not isinstance(interval, list) or len(interval) != 2:
            raise _record_error(index, slug, f"hours.{group} phải là null hoặc [giờ_mở, giờ_đóng].")
        for day in days:
            if (
                day not in hours
                and day in grouped_hours
                and grouped_hours[day] != interval
            ):
                raise _record_error(index, slug, f"giờ {day} có nhiều khung giờ nhóm bị xung đột.")
            grouped_hours[day] = interval

    normalized_hours = []
    for weekday, day in enumerate(WEEKDAYS):
        interval = hours[day] if day in hours else grouped_hours.get(day)
        if interval is None:
            continue
        if not isinstance(interval, list) or len(interval) != 2:
            raise _record_error(index, slug, f"hours.{day} phải là null hoặc [giờ_mở, giờ_đóng].")
        normalized_hours.append(
            (weekday, _parse_time(interval[0], index, slug, day), _parse_time(interval[1], index, slug, day))
        )

    menu = raw.get("menu")
    if menu is None:
        menu = []
    if not isinstance(menu, list):
        raise _record_error(index, slug, "menu phải là danh sách.")
    for menu_index, item in enumerate(menu, start=1):
        if not isinstance(item, dict) or not isinstance(item.get("name"), str) or not item["name"].strip():
            raise _record_error(index, slug, f"menu dòng {menu_index}: thiếu tên món.")
        for field in ("description", "image"):
            if item.get(field) is not None and not isinstance(item[field], str):
                raise _record_error(index, slug, f"menu dòng {menu_index}: {field} phải là chuỗi hoặc null.")
        price = item.get("price")
        if price is not None and (isinstance(price, bool) or not isinstance(price, int) or price < 0):
            raise _record_error(index, slug, f"menu dòng {menu_index}: price phải là số nguyên không âm hoặc null.")

    images = raw.get("images")
    if images is None:
        images = []
    if not isinstance(images, list):
        raise _record_error(index, slug, "images phải là danh sách.")
    if any(not isinstance(image, str) or not image.strip() for image in images):
        raise _record_error(index, slug, "mỗi ảnh phải là URL dạng chuỗi không rỗng.")

    return {
        "slug": slug,
        "name": raw["name"].strip(),
        "category": category,
        "area": area,
        "description": raw.get("description"),
        "address": raw.get("address"),
        "sub_area_text": raw.get("sub_area"),
        "phone": raw.get("phone"),
        "zalo": raw.get("zalo"),
        "facebook": raw.get("facebook"),
        "website": raw.get("website"),
        "price_level": price_level,
        "service_modes": service_modes,
        "status": status,
        "lat": lat,
        "lng": lng,
        "hours": normalized_hours,
        "menu": menu,
        "images": images,
    }


def validate_records(raw_records: Any) -> list[dict[str, Any]]:
    if not isinstance(raw_records, list):
        raise SeedValidationError("Tệp seed phải chứa một JSON array.")
    records = [validate_record(raw, index) for index, raw in enumerate(raw_records, start=1)]
    seen = set()
    for index, record in enumerate(records, start=1):
        if record["slug"] in seen:
            raise _record_error(index, record["slug"], "slug bị trùng trong tệp seed.")
        seen.add(record["slug"])
    return records
