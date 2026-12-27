import uuid
from datetime import time
from typing import Literal, Optional
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ServiceMode = Literal["dine_in", "takeaway", "delivery", "online_only"]
OpeningStatus = Literal["open", "not_yet_open", "closed", "unknown"]
BusinessLinkKind = Literal["social", "review"]


class TextCorrectionIn(BaseModel):
    text: str = Field(max_length=10000)


class TextCorrectionOut(BaseModel):
    text: str


class BusinessLinkIn(BaseModel):
    kind: BusinessLinkKind
    label: str = Field(min_length=1, max_length=120)
    url: str = Field(min_length=1, max_length=1000)
    sort_order: int = Field(default=0, ge=0)

    @field_validator("label")
    @classmethod
    def normalize_label(cls, value: str) -> str:
        label = value.strip()
        if not label:
            raise ValueError("Tên liên kết không được để trống.")
        return label

    @field_validator("url")
    @classmethod
    def validate_url(cls, value: str) -> str:
        value = value.strip()
        parsed = urlparse(value)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("Liên kết phải là URL http hoặc https hợp lệ.")
        return value


class BusinessLinkOut(BusinessLinkIn):
    id: uuid.UUID

    model_config = ConfigDict(from_attributes=True)


class ProposalMeta(BaseModel):
    submitter_name: Optional[str] = Field(default=None, max_length=160)
    submitter_contact: Optional[str] = Field(default=None, max_length=320)
    note: Optional[str] = Field(default=None, max_length=3000)


class BusinessImageProposalIn(BaseModel):
    image_url: str = Field(min_length=1, max_length=1000)
    alt_text: Optional[str] = Field(default=None, max_length=300)
    sort_order: int = Field(default=0, ge=0)


class MenuItemProposalIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category_name: Optional[str] = Field(default=None, max_length=120)
    description: Optional[str] = Field(default=None, max_length=1000)
    price: Optional[int] = Field(default=None, ge=0)

    @field_validator("name")
    @classmethod
    def normalize_menu_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Tên món không được để trống.")
        return name

    @field_validator("category_name")
    @classmethod
    def normalize_menu_category(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        category_name = value.strip()
        return category_name or None


class BusinessProposalCreateIn(ProposalMeta):
    name: str = Field(min_length=1, max_length=200)
    category_id: uuid.UUID
    category_ids: Optional[list[uuid.UUID]] = None
    area_id: uuid.UUID
    description: Optional[str] = Field(default=None, max_length=10000)
    address: Optional[str] = Field(default=None, max_length=2000)
    sub_area: Optional[str] = Field(default=None, max_length=300)
    phone: Optional[str] = Field(default=None, max_length=40)
    price_level: Optional[int] = Field(default=None, ge=1, le=4)
    price_min: Optional[int] = Field(default=None, ge=0)
    price_max: Optional[int] = Field(default=None, ge=0)
    service_modes: list[ServiceMode] = Field(default_factory=list)
    delivery_available: Optional[bool] = None
    delivery_info: Optional[str] = Field(default=None, max_length=500)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    links: list[BusinessLinkIn] = Field(default_factory=list, max_length=30)
    menu: list[MenuItemProposalIn] = Field(default_factory=list, max_length=500)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Tên quán không được để trống.")
        return name

    @field_validator("service_modes")
    @classmethod
    def validate_service_modes(cls, modes: list[ServiceMode]) -> list[ServiceMode]:
        if len(set(modes)) != len(modes):
            raise ValueError("Không được chọn trùng hình thức phục vụ.")
        if "online_only" in modes and len(modes) > 1:
            raise ValueError("“Chỉ bán online” không thể chọn cùng hình thức khác.")
        return modes

    @model_validator(mode="after")
    def validate_delivery_info(self):
        if self.delivery_info is not None and self.delivery_available is not True:
            raise ValueError("Chỉ nhập thông tin giao hàng khi xác nhận có ship.")
        return self

    @model_validator(mode="after")
    def validate_coordinates(self):
        if self.category_ids is not None:
            if not self.category_ids or len(set(self.category_ids)) != len(self.category_ids):
                raise ValueError("Hãy chọn ít nhất một danh mục và không chọn trùng.")
            if self.category_ids[0] != self.category_id:
                raise ValueError("Danh mục chính phải là danh mục được chọn đầu tiên.")
        if (self.lat is None) != (self.lng is None):
            raise ValueError("lat và lng phải được truyền cùng nhau.")
        if self.lat == 0 and self.lng == 0:
            raise ValueError("Tọa độ 0,0 không hợp lệ.")
        if self.price_min is not None and self.price_max is not None:
            if self.price_min > self.price_max:
                raise ValueError("Mức giá từ không thể cao hơn mức giá đến.")
        return self


class BusinessEditProposalIn(ProposalMeta):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    category_id: Optional[uuid.UUID] = None
    category_ids: Optional[list[uuid.UUID]] = None
    area_id: Optional[uuid.UUID] = None
    description: Optional[str] = Field(default=None, max_length=10000)
    address: Optional[str] = Field(default=None, max_length=2000)
    sub_area: Optional[str] = Field(default=None, max_length=300)
    phone: Optional[str] = Field(default=None, max_length=40)
    price_level: Optional[int] = Field(default=None, ge=1, le=4)
    price_min: Optional[int] = Field(default=None, ge=0)
    price_max: Optional[int] = Field(default=None, ge=0)
    service_modes: Optional[list[ServiceMode]] = None
    delivery_available: Optional[bool] = None
    delivery_info: Optional[str] = Field(default=None, max_length=500)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    links: Optional[list[BusinessLinkIn]] = Field(default=None, max_length=30)
    menu: Optional[list[MenuItemProposalIn]] = Field(default=None, max_length=500)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        name = value.strip()
        if not name:
            raise ValueError("Tên quán không được để trống.")
        return name

    @field_validator("service_modes")
    @classmethod
    def validate_service_modes(
        cls, modes: Optional[list[ServiceMode]]
    ) -> Optional[list[ServiceMode]]:
        if modes is not None and len(set(modes)) != len(modes):
            raise ValueError("Không được chọn trùng hình thức phục vụ.")
        if modes is not None and "online_only" in modes and len(modes) > 1:
            raise ValueError("“Chỉ bán online” không thể chọn cùng hình thức khác.")
        return modes

    @model_validator(mode="after")
    def validate_changes(self):
        if not (self.model_fields_set - {"submitter_name", "submitter_contact", "note"}):
            raise ValueError("Cần cung cấp ít nhất một thông tin đề xuất chỉnh sửa.")
        if self.category_ids is not None:
            if not self.category_ids or len(set(self.category_ids)) != len(self.category_ids):
                raise ValueError("Hãy chọn ít nhất một danh mục và không chọn trùng.")
            if self.category_id is not None and self.category_ids[0] != self.category_id:
                raise ValueError("Danh mục chính phải là danh mục được chọn đầu tiên.")
        for field in ("name", "category_id", "area_id"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError("Tên quán, danh mục và khu vực không được để trống.")
        if ("lat" in self.model_fields_set) != ("lng" in self.model_fields_set):
            raise ValueError("lat và lng phải được truyền cùng nhau.")
        if self.lat == 0 and self.lng == 0:
            raise ValueError("Tọa độ 0,0 không hợp lệ.")
        if "price_min" in self.model_fields_set and "price_max" in self.model_fields_set:
            if (
                self.price_min is not None
                and self.price_max is not None
                and self.price_min > self.price_max
            ):
                raise ValueError("Mức giá từ không thể cao hơn mức giá đến.")
        if self.delivery_info is not None and self.delivery_available is not True:
            raise ValueError("Chỉ nhập thông tin giao hàng khi xác nhận có ship.")
        return self


class BusinessClosedReportIn(ProposalMeta):
    pass


class BusinessQualityComplaintIn(BaseModel):
    note: str = Field(min_length=1, max_length=3000)

    @field_validator("note")
    @classmethod
    def normalize_note(cls, value: str) -> str:
        note = value.strip()
        if not note:
            raise ValueError("Hãy nhập nội dung khiếu nại.")
        return note


class BusinessSuggestionCreatedOut(BaseModel):
    id: uuid.UUID
    status: Literal["pending"]


class CategoryOut(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    parent_id: Optional[uuid.UUID]
    coming_soon: bool
    sort_order: int

    model_config = ConfigDict(from_attributes=True)


class AreaOut(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    parent_id: Optional[uuid.UUID]

    model_config = ConfigDict(from_attributes=True)


class HoursOut(BaseModel):
    weekday: int
    opens_at: time
    closes_at: time

    model_config = ConfigDict(from_attributes=True)


class ImageOut(BaseModel):
    image_url: str
    alt_text: Optional[str]
    sort_order: int

    model_config = ConfigDict(from_attributes=True)


class MenuItemOut(BaseModel):
    id: uuid.UUID
    name: str
    category_name: Optional[str]
    description: Optional[str]
    price: Optional[int]
    image_url: Optional[str]

    model_config = ConfigDict(from_attributes=True)


class BusinessOut(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    description: Optional[str]
    address: Optional[str]
    sub_area: Optional[str]
    category_slug: str
    category_name: str = ""
    category_ids: list[uuid.UUID] = Field(default_factory=list)
    area_slug: str
    phone: Optional[str]
    zalo: Optional[str]
    facebook: Optional[str]
    website: Optional[str]
    price_level: Optional[int]
    price_min: Optional[int] = None
    price_max: Optional[int] = None
    menu_min_price: Optional[int] = None
    menu_max_price: Optional[int] = None
    service_modes: list[ServiceMode] = Field(default_factory=list)
    delivery_available: Optional[bool] = None
    delivery_info: Optional[str] = None
    permanently_closed: bool = False
    links: list[BusinessLinkOut] = Field(default_factory=list)
    is_open_now: Optional[bool] = None
    opening_status: OpeningStatus = "unknown"
    lat: Optional[float]
    lng: Optional[float]
    has_location: bool
    images: list[ImageOut] = Field(default_factory=list)
    hours: list[HoursOut] = Field(default_factory=list)


class BusinessPage(BaseModel):
    items: list[BusinessOut]
    total: int
    page: int
    page_size: int
    missing_location_count: int
