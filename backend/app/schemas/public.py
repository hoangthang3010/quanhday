import uuid
from datetime import time
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

ServiceMode = Literal["dine_in", "takeaway", "delivery", "online_only"]
OpeningStatus = Literal["open", "not_yet_open", "closed", "unknown"]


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
    area_slug: str
    phone: Optional[str]
    zalo: Optional[str]
    facebook: Optional[str]
    website: Optional[str]
    price_level: Optional[int]
    service_modes: list[ServiceMode] = Field(default_factory=list)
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
