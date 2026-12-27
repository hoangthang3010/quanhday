import uuid
from datetime import datetime, time
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.public import BusinessLinkIn, BusinessLinkOut, HoursOut, ImageOut, ServiceMode


def _validate_service_modes(modes: list[ServiceMode]) -> list[ServiceMode]:
    if len(set(modes)) != len(modes):
        raise ValueError("Không được chọn trùng hình thức phục vụ.")
    if "online_only" in modes and len(modes) > 1:
        raise ValueError("“Chỉ bán online” không thể chọn cùng hình thức khác.")
    return modes


def _validate_price_range(price_min: Optional[int], price_max: Optional[int]) -> None:
    if price_min is not None and price_max is not None and price_min > price_max:
        raise ValueError("Mức giá từ không thể cao hơn mức giá đến.")


def _validate_category_ids(
    category_id: Optional[uuid.UUID], category_ids: Optional[list[uuid.UUID]]
) -> None:
    if category_ids is None:
        return
    if not category_ids or len(set(category_ids)) != len(category_ids):
        raise ValueError("Hãy chọn ít nhất một danh mục và không chọn trùng.")
    if category_id is not None and category_ids[0] != category_id:
        raise ValueError("Danh mục chính phải là danh mục được chọn đầu tiên.")


class HoursIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    opens_at: time
    closes_at: time


class ImageIn(BaseModel):
    image_url: str = Field(min_length=1, max_length=1000)
    alt_text: Optional[str] = Field(default=None, max_length=300)
    sort_order: int = Field(default=0, ge=0)


class MenuItemIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category_name: Optional[str] = Field(default=None, max_length=120)
    description: Optional[str] = None
    price: Optional[int] = Field(default=None, ge=0)
    image_url: Optional[str] = Field(default=None, max_length=1000)
    sort_order: int = Field(default=0, ge=0)


class BusinessCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category_id: uuid.UUID
    category_ids: Optional[list[uuid.UUID]] = None
    area_id: uuid.UUID
    description: Optional[str] = None
    address: Optional[str] = None
    sub_area: Optional[str] = None
    phone: Optional[str] = Field(default=None, max_length=40)
    zalo: Optional[str] = Field(default=None, max_length=500)
    facebook: Optional[str] = Field(default=None, max_length=500)
    website: Optional[str] = Field(default=None, max_length=500)
    price_level: Optional[int] = Field(default=None, ge=1, le=4)
    price_min: Optional[int] = Field(default=None, ge=0)
    price_max: Optional[int] = Field(default=None, ge=0)
    service_modes: list[ServiceMode] = Field(default_factory=list)
    delivery_available: Optional[bool] = None
    delivery_info: Optional[str] = Field(default=None, max_length=500)
    links: list[BusinessLinkIn] = Field(default_factory=list, max_length=30)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    hours: list[HoursIn] = Field(default_factory=list)
    images: list[ImageIn] = Field(default_factory=list)
    menu: list[MenuItemIn] = Field(default_factory=list)

    @field_validator("service_modes")
    @classmethod
    def validate_service_modes(cls, modes: list[ServiceMode]) -> list[ServiceMode]:
        return _validate_service_modes(modes)

    @model_validator(mode="after")
    def validate_coordinates(self):
        _validate_category_ids(self.category_id, self.category_ids)
        if (self.lat is None) != (self.lng is None):
            raise ValueError("lat và lng phải được truyền cùng nhau.")
        if self.lat == 0 and self.lng == 0:
            raise ValueError("Tọa độ 0,0 không hợp lệ.")
        if len({hour.weekday for hour in self.hours}) != len(self.hours):
            raise ValueError("Mỗi ngày trong tuần chỉ được khai báo một lần.")
        if self.delivery_info is not None and self.delivery_available is not True:
            raise ValueError("Chỉ nhập thông tin giao hàng khi xác nhận có ship.")
        _validate_price_range(self.price_min, self.price_max)
        return self


class BusinessUpdateIn(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    category_id: Optional[uuid.UUID] = None
    category_ids: Optional[list[uuid.UUID]] = None
    area_id: Optional[uuid.UUID] = None
    description: Optional[str] = None
    address: Optional[str] = None
    sub_area: Optional[str] = None
    phone: Optional[str] = Field(default=None, max_length=40)
    zalo: Optional[str] = Field(default=None, max_length=500)
    facebook: Optional[str] = Field(default=None, max_length=500)
    website: Optional[str] = Field(default=None, max_length=500)
    price_level: Optional[int] = Field(default=None, ge=1, le=4)
    price_min: Optional[int] = Field(default=None, ge=0)
    price_max: Optional[int] = Field(default=None, ge=0)
    service_modes: list[ServiceMode] = Field(default_factory=list)
    delivery_available: Optional[bool] = None
    delivery_info: Optional[str] = Field(default=None, max_length=500)
    links: Optional[list[BusinessLinkIn]] = Field(default=None, max_length=30)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    hours: Optional[list[HoursIn]] = None
    images: Optional[list[ImageIn]] = None

    @field_validator("service_modes")
    @classmethod
    def validate_service_modes(cls, modes: list[ServiceMode]) -> list[ServiceMode]:
        return _validate_service_modes(modes)

    @model_validator(mode="after")
    def validate_coordinates(self):
        _validate_category_ids(self.category_id, self.category_ids)
        if ("lat" in self.model_fields_set) != ("lng" in self.model_fields_set):
            raise ValueError("lat và lng phải được cập nhật cùng nhau.")
        if self.lat == 0 and self.lng == 0:
            raise ValueError("Tọa độ 0,0 không hợp lệ.")
        if self.hours is not None and len({hour.weekday for hour in self.hours}) != len(self.hours):
            raise ValueError("Mỗi ngày trong tuần chỉ được khai báo một lần.")
        if {"price_min", "price_max"} <= self.model_fields_set:
            _validate_price_range(self.price_min, self.price_max)
        if "delivery_info" in self.model_fields_set and self.delivery_info is not None:
            if self.delivery_available is not True:
                raise ValueError("Chỉ nhập thông tin giao hàng khi xác nhận có ship.")
        return self


class BusinessManageOut(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    description: Optional[str]
    address: Optional[str]
    sub_area: Optional[str]
    category_id: uuid.UUID
    category_ids: list[uuid.UUID] = Field(default_factory=list)
    category_slug: str
    category_name: str
    area_id: uuid.UUID
    area_slug: str
    area_name: str
    phone: Optional[str]
    zalo: Optional[str]
    facebook: Optional[str]
    website: Optional[str]
    price_level: Optional[int]
    price_min: Optional[int] = None
    price_max: Optional[int] = None
    service_modes: list[ServiceMode] = Field(default_factory=list)
    delivery_available: Optional[bool] = None
    delivery_info: Optional[str] = None
    permanently_closed: bool = False
    links: list[BusinessLinkOut] = Field(default_factory=list)
    status: str
    lat: Optional[float]
    lng: Optional[float]
    has_location: bool
    hours: list[HoursOut] = Field(default_factory=list)
    images: list[ImageOut] = Field(default_factory=list)


class BusinessManagePage(BaseModel):
    items: list[BusinessManageOut]
    total: int
    page: int
    page_size: int


class BusinessStatusIn(BaseModel):
    status: Literal["pending", "approved", "hidden"]


class LocationUpdateIn(BaseModel):
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)

    @model_validator(mode="after")
    def validate_coordinates(self):
        if (self.lat is None) != (self.lng is None):
            raise ValueError("lat và lng phải được truyền cùng nhau.")
        if self.lat == 0 and self.lng == 0:
            raise ValueError("Tọa độ 0,0 không hợp lệ.")
        return self


class LocationUpdateOut(BaseModel):
    business: BusinessManageOut
    warnings: list[str] = Field(default_factory=list)


class BusinessSuggestionReviewIn(BaseModel):
    status: Literal["approved", "rejected"]
    review_note: Optional[str] = Field(default=None, max_length=3000)


class OcrVocabularyTermOut(BaseModel):
    id: uuid.UUID
    term: str

    model_config = ConfigDict(from_attributes=True)


class OcrVocabularyTermsIn(BaseModel):
    terms: list[str] = Field(min_length=1, max_length=500)

    @field_validator("terms")
    @classmethod
    def normalize_terms(cls, terms: list[str]) -> list[str]:
        normalized = [term.strip() for term in terms]
        if any(not term or len(term) > 120 for term in normalized):
            raise ValueError("Mỗi cụm từ phải có từ 1 đến 120 ký tự.")
        return list(dict.fromkeys(normalized))


class BusinessSuggestionOut(BaseModel):
    id: uuid.UUID
    kind: Literal["new_business", "edit_business", "closed_business", "quality_complaint"]
    business_id: Optional[uuid.UUID]
    business_name: Optional[str]
    payload: dict[str, object]
    submitter_name: Optional[str]
    submitter_contact: Optional[str]
    note: Optional[str]
    status: Literal["pending", "approved", "rejected"]
    review_note: Optional[str]
    created_at: datetime
    reviewed_at: Optional[datetime]


class UserAdminOut(BaseModel):
    id: uuid.UUID
    email: str
    role: str
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UserAdminUpdateIn(BaseModel):
    role: Optional[Literal["owner", "admin"]] = None
    is_active: Optional[bool] = None


class CategoryCreateIn(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=120)
    name: str = Field(min_length=1, max_length=160)
    parent_id: Optional[uuid.UUID] = None
    is_active: bool = True
    coming_soon: bool = False
    sort_order: int = 0


class CategoryAdminOut(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    parent_id: Optional[uuid.UUID]
    is_active: bool
    coming_soon: bool
    sort_order: int

    model_config = ConfigDict(from_attributes=True)


class CategoryUpdateIn(BaseModel):
    slug: Optional[str] = Field(default=None, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=120)
    name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    parent_id: Optional[uuid.UUID] = None
    is_active: Optional[bool] = None
    coming_soon: Optional[bool] = None
    sort_order: Optional[int] = None


class AreaCreateIn(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=120)
    name: str = Field(min_length=1, max_length=160)
    parent_id: Optional[uuid.UUID] = None


class AreaUpdateIn(BaseModel):
    slug: Optional[str] = Field(default=None, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=120)
    name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    parent_id: Optional[uuid.UUID] = None
