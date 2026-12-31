import asyncio
import logging
import re
import time as monotonic_time
import unicodedata
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import get_admin_user, get_business_manager, get_current_user
from app.core.config import settings
from app.db.session import get_session
from app.models import (
    Area,
    Business,
    BusinessImage,
    BusinessLink,
    BusinessSuggestion,
    Category,
    MenuItem,
    OcrVocabularyTerm,
    RefreshToken,
    User,
)
from app.schemas.management import (
    AreaCreateIn,
    AreaUpdateIn,
    BusinessCreateIn,
    BusinessManageOut,
    BusinessManagePage,
    BusinessStatusIn,
    BusinessSuggestionOut,
    BusinessSuggestionReviewIn,
    BusinessUpdateIn,
    CategoryAdminOut,
    CategoryCreateIn,
    CategoryUpdateIn,
    LocationUpdateIn,
    LocationUpdateOut,
    MenuItemIn,
    OcrVocabularyTermOut,
    OcrVocabularyTermsIn,
    UserAdminOut,
    UserAdminUpdateIn,
)
from app.schemas.public import (
    AreaOut,
    BusinessEditProposalIn,
    BusinessProposalCreateIn,
    BusinessSuggestionCreatedOut,
    MenuItemOut,
)
from app.services.management import (
    get_business_for_owner,
    get_managed_business,
    list_managed_businesses,
    location_point,
    replace_hours,
    replace_images,
    replace_links,
)
from app.services.business_media import delete_business_media
from app.services.menu_vocabulary import normalize_service_name
from app.services.seed_import import is_outside_ocean_park

owner_router = APIRouter(prefix="/owner", tags=["owner"])
admin_router = APIRouter(prefix="/admin", tags=["admin"])
geocoding_router = APIRouter(prefix="/geocoding", tags=["geocoding"])

_slug_cleanup = re.compile(r"[^a-z0-9]+")
_geocode_cache: dict[str, tuple[float, list[dict[str, Any]]]] = {}
_geocode_lock = asyncio.Lock()
_last_nominatim_request = 0.0
_GEOCODE_CACHE_SECONDS = 24 * 60 * 60
_photon_cache: dict[str, tuple[float, list[dict[str, Any]]]] = {}
_photon_lock = asyncio.Lock()
_last_photon_request = 0.0
_PHOTON_CACHE_SECONDS = 60 * 60
logger = logging.getLogger(__name__)


def _business_status_on_create(user: User) -> str:
    return "approved" if user.role == "admin" else "pending"


def _business_status_after_edit(status_value: str, user: User) -> str:
    if user.role == "admin":
        return "approved" if status_value == "pending" else status_value
    return "pending" if status_value == "approved" else status_value


def _slugify(value: str) -> str:
    value = value.replace("đ", "d").replace("Đ", "D")
    normalized = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    slug = _slug_cleanup.sub("-", normalized.lower()).strip("-")
    return slug or "co-so"


async def _ensure_category_and_area(
    session: AsyncSession, category_id: uuid.UUID, area_id: uuid.UUID
) -> None:
    category = await session.scalar(
        select(Category.id).where(Category.id == category_id, Category.is_active.is_(True))
    )
    area = await session.scalar(select(Area.id).where(Area.id == area_id))
    if category is None:
        raise HTTPException(status_code=422, detail="Danh mục không tồn tại hoặc đang bị khóa.")
    if area is None:
        raise HTTPException(status_code=422, detail="Khu vực không tồn tại.")


async def _ensure_categories(
    session: AsyncSession, category_ids: list[uuid.UUID]
) -> list[Category]:
    if not category_ids or len(set(category_ids)) != len(category_ids):
        raise HTTPException(status_code=422, detail="Hãy chọn ít nhất một danh mục và không chọn trùng.")
    categories = await session.scalars(
        select(Category).where(
            Category.id.in_(category_ids),
            Category.is_active.is_(True),
        )
    )
    by_id = {category.id: category for category in categories}
    if len(by_id) != len(category_ids):
        raise HTTPException(status_code=422, detail="Danh mục không tồn tại hoặc đang bị khóa.")
    return [by_id[category_id] for category_id in category_ids]


async def _validate_tree_parent(
    session: AsyncSession,
    model: Any,
    parent_id: Optional[uuid.UUID],
    current_id: Optional[uuid.UUID] = None,
) -> None:
    if parent_id is None:
        return
    parent = await session.get(model, parent_id)
    if parent is None:
        raise HTTPException(status_code=422, detail="Danh mục cha hoặc khu vực cha không tồn tại.")
    seen = set()
    cursor = parent
    while cursor is not None:
        if cursor.id == current_id:
            raise HTTPException(status_code=422, detail="Không thể tạo quan hệ cha-con bị lặp.")
        if cursor.id in seen:
            raise HTTPException(status_code=409, detail="Cây danh mục hoặc khu vực hiện có vòng lặp.")
        seen.add(cursor.id)
        if cursor.parent_id is None:
            break
        cursor = await session.get(model, cursor.parent_id)


async def _commit_or_conflict(session: AsyncSession, message: str) -> None:
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(status_code=409, detail=message) from None


def _suggestion_output(suggestion: BusinessSuggestion) -> dict[str, Any]:
    return {
        "id": suggestion.id,
        "kind": suggestion.kind,
        "business_id": suggestion.business_id,
        "business_name": suggestion.business.name if suggestion.business else None,
        "payload": {
            key: value for key, value in suggestion.payload.items() if not key.startswith("_")
        },
        "submitter_name": suggestion.submitter_name,
        "submitter_contact": suggestion.submitter_contact,
        "note": suggestion.note,
        "status": suggestion.status,
        "review_note": suggestion.review_note,
        "created_at": suggestion.created_at,
        "reviewed_at": suggestion.reviewed_at,
    }


def _links_from_payload(items: list[dict[str, Any]]) -> list[BusinessLink]:
    return [
        BusinessLink(
            kind=item["kind"],
            label=item["label"].strip(),
            url=item["url"],
            sort_order=item.get("sort_order", 0),
        )
        for item in items
    ]


@owner_router.get("/businesses", response_model=BusinessManagePage)
async def owner_businesses(
    page: int = Query(1, ge=1),
    page_size: int = Query(30, ge=1, le=100),
    user: User = Depends(get_business_manager),
    session: AsyncSession = Depends(get_session),
):
    return await list_managed_businesses(
        session,
        owner_id=user.id if user.role == "owner" else None,
        page=page,
        page_size=page_size,
    )


@owner_router.post(
    "/businesses", response_model=BusinessManageOut, status_code=status.HTTP_201_CREATED
)
async def create_business(
    payload: BusinessCreateIn,
    user: User = Depends(get_business_manager),
    session: AsyncSession = Depends(get_session),
):
    await _ensure_category_and_area(session, payload.category_id, payload.area_id)
    categories = await _ensure_categories(
        session, payload.category_ids or [payload.category_id]
    )
    if categories[0].id != payload.category_id:
        raise HTTPException(status_code=422, detail="Danh mục chính phải là danh mục được chọn đầu tiên.")
    slug = f"{_slugify(payload.name)}-{uuid.uuid4().hex[:8]}"
    business = Business(
        owner_id=user.id if user.role == "owner" else None,
        category_id=payload.category_id,
        area_id=payload.area_id,
        slug=slug,
        name=payload.name.strip(),
        description=payload.description,
        address=payload.address,
        sub_area_text=payload.sub_area,
        phone=payload.phone,
        zalo=payload.zalo,
        facebook=payload.facebook,
        website=payload.website,
        price_level=payload.price_level,
        price_min=payload.price_min,
        price_max=payload.price_max,
        service_modes=payload.service_modes,
        delivery_available=payload.delivery_available,
        delivery_info=payload.delivery_info,
        status=_business_status_on_create(user),
        admin_modified=user.role == "admin",
        location=location_point(payload.lat, payload.lng),
    )
    business.categories = categories
    replace_hours(business, payload.hours)
    replace_images(business, payload.images)
    replace_links(business, payload.links)
    business.menu_items = [
        MenuItem(
            name=item.name.strip(),
            category_name=item.category_name.strip() if item.category_name else None,
            description=item.description,
            price=item.price,
            image_url=item.image_url,
            sort_order=item.sort_order,
        )
        for item in payload.menu
    ]
    session.add(business)
    await _commit_or_conflict(session, "Không thể tạo cơ sở với dữ liệu bị trùng.")
    output = await get_managed_business(
        session,
        business.id,
        owner_id=user.id if user.role == "owner" else None,
    )
    if output is None:
        raise HTTPException(status_code=500, detail="Không thể tải cơ sở vừa tạo.")
    return output


@owner_router.patch("/businesses/{business_id}", response_model=BusinessManageOut)
async def update_business(
    business_id: uuid.UUID,
    payload: BusinessUpdateIn,
    user: User = Depends(get_business_manager),
    session: AsyncSession = Depends(get_session),
):
    business = await get_business_for_owner(
        session, business_id, user.id if user.role == "owner" else None
    )
    if business is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cơ sở.")
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=422, detail="Cần cung cấp ít nhất một trường để cập nhật.")
    category_ids = changes.pop("category_ids", None)
    if category_ids is not None:
        categories = await _ensure_categories(session, category_ids)
        if "category_id" in changes and changes["category_id"] != categories[0].id:
            raise HTTPException(status_code=422, detail="Danh mục chính phải là danh mục được chọn đầu tiên.")
        changes["category_id"] = categories[0].id
        business.categories = categories
    elif "category_id" in changes:
        category = (await _ensure_categories(session, [changes["category_id"]]))[0]
        secondary_categories = [
            item for item in business.categories if item.id != business.category_id
        ]
        business.categories = [category, *secondary_categories]
    price_min = changes.get("price_min", business.price_min)
    price_max = changes.get("price_max", business.price_max)
    if price_min is not None and price_max is not None and price_min > price_max:
        raise HTTPException(status_code=422, detail="Mức giá từ không thể cao hơn mức giá đến.")
    if "delivery_available" in changes and changes["delivery_available"] is not True:
        changes["delivery_info"] = None
    if "parent_id" in changes:
        await _validate_tree_parent(session, Category, changes["parent_id"], category.id)
    if "category_id" in changes or "area_id" in changes:
        category_id = changes.get("category_id", business.category_id)
        area_id = changes.get("area_id", business.area_id)
        if category_id is None or area_id is None:
            raise HTTPException(status_code=422, detail="Danh mục và khu vực không được để trống.")
        await _ensure_category_and_area(session, category_id, area_id)

    field_map = {
        "name": "name",
        "category_id": "category_id",
        "area_id": "area_id",
        "description": "description",
        "address": "address",
        "sub_area": "sub_area_text",
        "phone": "phone",
        "zalo": "zalo",
        "facebook": "facebook",
        "website": "website",
        "price_level": "price_level",
        "price_min": "price_min",
        "price_max": "price_max",
        "service_modes": "service_modes",
        "delivery_available": "delivery_available",
        "delivery_info": "delivery_info",
    }
    for field, column in field_map.items():
        if field in changes:
            value = changes[field]
            if field == "name" and value is not None:
                value = value.strip()
            setattr(business, column, value)
    if "lat" in changes and "lng" in changes:
        business.location = location_point(changes["lat"], changes["lng"])
    if "hours" in changes and changes["hours"] is not None:
        replace_hours(business, payload.hours or [])
    if "images" in changes and changes["images"] is not None:
        replace_images(business, payload.images or [])
    if "links" in changes and changes["links"] is not None:
        replace_links(business, payload.links or [])
    if user.role == "admin":
        business.admin_modified = True
    business.status = _business_status_after_edit(business.status, user)
    await _commit_or_conflict(session, "Không thể cập nhật cơ sở.")
    output = await get_managed_business(
        session,
        business.id,
        owner_id=user.id if user.role == "owner" else None,
    )
    if output is None:
        raise HTTPException(status_code=500, detail="Không thể tải cơ sở vừa cập nhật.")
    return output


@owner_router.delete("/businesses/{business_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_business(
    business_id: uuid.UUID,
    user: User = Depends(get_business_manager),
    session: AsyncSession = Depends(get_session),
):
    business = await get_business_for_owner(
        session, business_id, user.id if user.role == "owner" else None
    )
    if business is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cơ sở.")
    business.deleted_at = datetime.now(timezone.utc)
    business.status = "hidden"
    if user.role == "admin":
        business.admin_modified = True
    await session.commit()


@owner_router.get(
    "/businesses/{business_id}/menu", response_model=list[MenuItemOut]
)
async def owner_menu(
    business_id: uuid.UUID,
    user: User = Depends(get_business_manager),
    session: AsyncSession = Depends(get_session),
):
    business = await get_business_for_owner(
        session, business_id, user.id if user.role == "owner" else None
    )
    if business is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cơ sở.")
    return sorted(
        (item for item in business.menu_items if item.is_active),
        key=lambda item: (item.sort_order, item.name),
    )


@owner_router.put(
    "/businesses/{business_id}/menu", response_model=list[MenuItemOut]
)
async def update_owner_menu(
    business_id: uuid.UUID,
    payload: list[MenuItemIn],
    user: User = Depends(get_business_manager),
    session: AsyncSession = Depends(get_session),
):
    business = await get_business_for_owner(
        session, business_id, user.id if user.role == "owner" else None
    )
    if business is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cơ sở.")
    for item in business.menu_items:
        item.is_active = False
    business.menu_items.extend(
        MenuItem(
            name=item.name.strip(),
            category_name=item.category_name.strip() if item.category_name else None,
            description=item.description,
            price=item.price,
            image_url=item.image_url,
            sort_order=item.sort_order,
        )
        for item in payload
    )
    if user.role == "admin":
        business.admin_modified = True
    business.status = _business_status_after_edit(business.status, user)
    await session.commit()
    return sorted(
        (item for item in business.menu_items if item.is_active),
        key=lambda item: (item.sort_order, item.name),
    )


@admin_router.get("/businesses", response_model=BusinessManagePage)
async def admin_businesses(
    has_location: Optional[bool] = None,
    status_filter: Optional[str] = Query(
        None, alias="status", pattern="^(pending|approved|hidden)$"
    ),
    page: int = Query(1, ge=1),
    page_size: int = Query(30, ge=1, le=100),
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    return await list_managed_businesses(
        session,
        has_location=has_location,
        status=status_filter,
        page=page,
        page_size=page_size,
    )


@admin_router.get("/suggestions", response_model=list[BusinessSuggestionOut])
async def admin_suggestions(
    status_filter: str = Query(
        "pending",
        alias="status",
        pattern="^(pending|approved|rejected)$",
    ),
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    suggestions = await session.scalars(
        select(BusinessSuggestion)
        .options(selectinload(BusinessSuggestion.business))
        .where(BusinessSuggestion.status == status_filter)
        .order_by(BusinessSuggestion.created_at.asc())
        .limit(200)
    )
    return [_suggestion_output(item) for item in suggestions]


@admin_router.patch(
    "/suggestions/{suggestion_id}", response_model=BusinessSuggestionOut
)
async def review_suggestion(
    suggestion_id: uuid.UUID,
    payload: BusinessSuggestionReviewIn,
    admin: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    suggestion = await session.scalar(
        select(BusinessSuggestion)
        .options(
            selectinload(BusinessSuggestion.business).selectinload(Business.links),
            selectinload(BusinessSuggestion.business).selectinload(Business.menu_items),
            selectinload(BusinessSuggestion.business).selectinload(Business.images),
        )
        .where(BusinessSuggestion.id == suggestion_id)
        .with_for_update()
    )
    if suggestion is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề xuất.")
    if suggestion.status != "pending":
        raise HTTPException(status_code=409, detail="Đề xuất này đã được xử lý.")

    now = datetime.now(timezone.utc)
    if payload.status == "approved":
        data = suggestion.payload
        if suggestion.kind == "new_business":
            category_id = uuid.UUID(str(data["category_id"]))
            category_ids = [
                uuid.UUID(str(value))
                for value in data.get("category_ids") or [category_id]
            ]
            area_id = uuid.UUID(str(data["area_id"]))
            await _ensure_category_and_area(session, category_id, area_id)
            categories = await _ensure_categories(session, category_ids)
            if categories[0].id != category_id:
                raise HTTPException(
                    status_code=422,
                    detail="Danh mục chính phải là danh mục được chọn đầu tiên.",
                )
            business = Business(
                id=uuid.uuid4(),
                owner_id=None,
                category_id=category_id,
                area_id=area_id,
                slug=f"{_slugify(str(data['name']))}-{uuid.uuid4().hex[:8]}",
                name=str(data["name"]).strip(),
                description=data.get("description"),
                address=data.get("address"),
                sub_area_text=data.get("sub_area"),
                phone=data.get("phone"),
                price_level=data.get("price_level"),
                price_min=data.get("price_min"),
                price_max=data.get("price_max"),
                service_modes=data.get("service_modes") or [],
                delivery_available=data.get("delivery_available"),
                delivery_info=data.get("delivery_info"),
                status="approved",
                location=location_point(data.get("lat"), data.get("lng")),
            )
            business.categories = categories
            business.links = _links_from_payload(data.get("links") or [])
            business.images = [
                BusinessImage(
                    image_url=item["image_url"],
                    alt_text=item.get("alt_text"),
                    sort_order=item.get("sort_order", index),
                )
                for index, item in enumerate(data.get("images") or [])
            ]
            business.menu_items = [
                MenuItem(
                    name=item["name"].strip(),
                    category_name=(item.get("category_name") or "").strip() or None,
                    description=item.get("description"),
                    price=item.get("price"),
                    sort_order=index,
                )
                for index, item in enumerate(data.get("menu") or [])
            ]
            session.add(business)
            suggestion.business = business
            suggestion.business_id = business.id
        elif suggestion.kind == "closed_business":
            business = suggestion.business
            if business is None or business.deleted_at is not None:
                raise HTTPException(status_code=404, detail="Cơ sở trong đề xuất không còn tồn tại.")
            business.permanently_closed = True
            business.status = "hidden"
        elif suggestion.kind == "quality_complaint":
            business = suggestion.business
            if business is None or business.deleted_at is not None:
                raise HTTPException(status_code=404, detail="Cơ sở trong khiếu nại không còn tồn tại.")
            business.status = "hidden"
        else:
            business = suggestion.business
            if business is None or business.deleted_at is not None:
                raise HTTPException(status_code=404, detail="Cơ sở trong đề xuất không còn tồn tại.")
            category_ids = data.get("category_ids")
            category_id = uuid.UUID(
                str(
                    data.get(
                        "category_id",
                        category_ids[0] if category_ids else business.category_id,
                    )
                )
            )
            if category_ids is not None:
                categories = await _ensure_categories(
                    session, [uuid.UUID(str(value)) for value in category_ids]
                )
                if categories[0].id != category_id:
                    raise HTTPException(
                        status_code=422,
                        detail="Danh mục chính phải là danh mục được chọn đầu tiên.",
                    )
                business.categories = categories
                business.category_id = categories[0].id
            elif "category_id" in data:
                primary_category = (await _ensure_categories(session, [category_id]))[0]
                secondary_categories = [
                    item
                    for item in business.categories
                    if item.id != business.category_id
                ]
                business.categories = [primary_category, *secondary_categories]
            if "category_id" in data or "category_ids" in data or "area_id" in data:
                area_id = uuid.UUID(str(data.get("area_id", business.area_id)))
                await _ensure_category_and_area(session, category_id, area_id)
            price_min = data.get("price_min", business.price_min)
            price_max = data.get("price_max", business.price_max)
            if price_min is not None and price_max is not None and price_min > price_max:
                raise HTTPException(status_code=422, detail="Mức giá từ không thể cao hơn mức giá đến.")
            field_map = {
                "name": "name",
                "category_id": "category_id",
                "area_id": "area_id",
                "description": "description",
                "address": "address",
                "sub_area": "sub_area_text",
                "phone": "phone",
                "price_level": "price_level",
                "price_min": "price_min",
                "price_max": "price_max",
                "service_modes": "service_modes",
                "delivery_available": "delivery_available",
                "delivery_info": "delivery_info",
            }
            for field, column in field_map.items():
                if field in data:
                    value = data[field]
                    if field in {"category_id", "area_id"}:
                        value = uuid.UUID(str(value))
                    elif field == "name":
                        value = value.strip()
                    setattr(business, column, value)
            if "delivery_available" in data and data["delivery_available"] is not True:
                business.delivery_info = None
            if "lat" in data and "lng" in data:
                business.location = location_point(data["lat"], data["lng"])
            if "links" in data:
                business.links = _links_from_payload(data["links"])
            if "images" in data:
                next_sort_order = max(
                    (image.sort_order for image in business.images),
                    default=-1,
                ) + 1
                business.images.extend(
                    BusinessImage(
                        image_url=item["image_url"],
                        alt_text=item.get("alt_text"),
                        sort_order=next_sort_order + index,
                    )
                    for index, item in enumerate(data["images"])
                )
            if "menu" in data:
                for item in business.menu_items:
                    item.is_active = False
                business.menu_items.extend(
                    MenuItem(
                        name=item["name"].strip(),
                        category_name=(item.get("category_name") or "").strip() or None,
                        description=item.get("description"),
                        price=item.get("price"),
                        sort_order=index,
                    )
                    for index, item in enumerate(data["menu"] or [])
                )
        business.admin_modified = True
        suggestion.status = "approved"
    else:
        suggestion.status = "rejected"

    uploaded_media_ids = suggestion.payload.get("_uploaded_media_ids", [])
    suggestion.payload = {
        key: value for key, value in suggestion.payload.items() if not key.startswith("_")
    }
    suggestion.reviewed_by = admin.id
    suggestion.reviewed_at = now
    suggestion.review_note = payload.review_note
    await _commit_or_conflict(session, "Không thể duyệt đề xuất với dữ liệu hiện tại.")
    if payload.status == "rejected" and uploaded_media_ids:
        try:
            await asyncio.to_thread(delete_business_media, uploaded_media_ids)
        except OSError:
            logger.exception(
                "Could not delete images for rejected business suggestion %s",
                suggestion.id,
            )
    return _suggestion_output(suggestion)


@admin_router.patch("/businesses/{business_id}/status", response_model=BusinessManageOut)
async def set_business_status(
    business_id: uuid.UUID,
    payload: BusinessStatusIn,
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    business = await session.scalar(
        select(Business).where(Business.id == business_id, Business.deleted_at.is_(None))
    )
    if business is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cơ sở.")
    business.status = payload.status
    business.admin_modified = True
    await session.commit()
    output = await get_managed_business(session, business_id)
    if output is None:
        raise HTTPException(status_code=500, detail="Không thể tải cơ sở sau khi cập nhật.")
    return output


@admin_router.delete(
    "/businesses/{business_id}", status_code=status.HTTP_204_NO_CONTENT
)
async def delete_admin_business(
    business_id: uuid.UUID,
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    business = await session.scalar(
        select(Business).where(Business.id == business_id, Business.deleted_at.is_(None))
    )
    if business is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cơ sở.")
    business.deleted_at = datetime.now(timezone.utc)
    business.status = "hidden"
    business.admin_modified = True
    await session.commit()


@admin_router.patch(
    "/businesses/{business_id}/location", response_model=LocationUpdateOut
)
async def set_business_location(
    business_id: uuid.UUID,
    payload: LocationUpdateIn,
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    business = await session.scalar(
        select(Business).where(Business.id == business_id, Business.deleted_at.is_(None))
    )
    if business is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cơ sở.")
    business.location = location_point(payload.lat, payload.lng)
    business.admin_modified = True
    await session.commit()
    output = await get_managed_business(session, business_id)
    if output is None:
        raise HTTPException(status_code=500, detail="Không thể tải cơ sở sau khi cập nhật.")
    warnings = []
    if payload.lat is not None and payload.lng is not None and is_outside_ocean_park(payload.lat, payload.lng):
        warnings.append("Tọa độ nằm ngoài vùng Ocean Park; hãy kiểm tra lại thứ tự lat, lng.")
    return {"business": output, "warnings": warnings}


@admin_router.get("/users", response_model=list[UserAdminOut])
async def admin_users(
    q: Optional[str] = Query(None, max_length=160),
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    statement = select(User).order_by(User.created_at.desc())
    if q:
        statement = statement.where(User.email.ilike(f"%{q.strip()}%"))
    return list(await session.scalars(statement.limit(200)))


@admin_router.get("/categories", response_model=list[CategoryAdminOut])
async def admin_categories(
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    return list(
        await session.scalars(select(Category).order_by(Category.sort_order, Category.name))
    )


@admin_router.get("/areas", response_model=list[AreaOut])
async def admin_areas(
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    return list(await session.scalars(select(Area).order_by(Area.name)))


@admin_router.get("/ocr-vocabulary", response_model=list[OcrVocabularyTermOut])
async def admin_ocr_vocabulary(
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    return list(
        await session.scalars(
            select(OcrVocabularyTerm).order_by(OcrVocabularyTerm.normalized_term)
        )
    )


@admin_router.post(
    "/ocr-vocabulary",
    response_model=list[OcrVocabularyTermOut],
    status_code=status.HTTP_201_CREATED,
)
async def add_ocr_vocabulary(
    payload: OcrVocabularyTermsIn,
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    normalized_terms: dict[str, str] = {}
    for term in payload.terms:
        normalized_terms.setdefault(normalize_service_name(term), term.strip())
    existing = set(
        await session.scalars(
            select(OcrVocabularyTerm.normalized_term).where(
                OcrVocabularyTerm.normalized_term.in_(normalized_terms)
            )
        )
    )
    session.add_all(
        OcrVocabularyTerm(term=term, normalized_term=normalized_term)
        for normalized_term, term in normalized_terms.items()
        if normalized_term not in existing
    )
    await _commit_or_conflict(session, "Một hoặc nhiều cụm từ đã được thêm.")
    return list(
        await session.scalars(
            select(OcrVocabularyTerm).order_by(OcrVocabularyTerm.normalized_term)
        )
    )


@admin_router.delete("/ocr-vocabulary/{term_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_ocr_vocabulary_term(
    term_id: uuid.UUID,
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    term = await session.get(OcrVocabularyTerm, term_id)
    if term is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cụm từ.")
    await session.delete(term)
    await session.commit()


@admin_router.patch("/users/{user_id}", response_model=UserAdminOut)
async def update_user(
    user_id: uuid.UUID,
    payload: UserAdminUpdateIn,
    admin: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng.")
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=422, detail="Cần cung cấp ít nhất một trường để cập nhật.")
    if "parent_id" in changes:
        await _validate_tree_parent(session, Area, changes["parent_id"], area.id)
    if user.id == admin.id and (
        changes.get("is_active") is False or changes.get("role") == "owner"
    ):
        raise HTTPException(status_code=422, detail="Không thể tự khóa hoặc hạ quyền tài khoản đang dùng.")
    for field, value in changes.items():
        if value is not None:
            setattr(user, field, value)
    if user.is_active is False:
        await session.execute(
            RefreshToken.__table__.update()
            .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=datetime.now(timezone.utc))
        )
    await session.commit()
    return user


@admin_router.post("/categories", response_model=CategoryAdminOut, status_code=201)
async def create_category(
    payload: CategoryCreateIn,
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    await _validate_tree_parent(session, Category, payload.parent_id)
    category = Category(**payload.model_dump())
    session.add(category)
    await _commit_or_conflict(session, "Slug danh mục đã tồn tại hoặc danh mục cha không hợp lệ.")
    await session.refresh(category)
    return category


@admin_router.patch("/categories/{category_id}", response_model=CategoryAdminOut)
async def update_category(
    category_id: uuid.UUID,
    payload: CategoryUpdateIn,
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    category = await session.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy danh mục.")
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=422, detail="Cần cung cấp ít nhất một trường để cập nhật.")
    for field, value in changes.items():
        setattr(category, field, value.strip() if field == "name" and value is not None else value)
    await _commit_or_conflict(session, "Slug danh mục đã tồn tại hoặc danh mục cha không hợp lệ.")
    await session.refresh(category)
    return category


@admin_router.post("/areas", response_model=AreaOut, status_code=201)
async def create_area(
    payload: AreaCreateIn,
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    await _validate_tree_parent(session, Area, payload.parent_id)
    area = Area(**payload.model_dump())
    session.add(area)
    await _commit_or_conflict(session, "Slug khu vực đã tồn tại hoặc khu vực cha không hợp lệ.")
    await session.refresh(area)
    return area


@admin_router.patch("/areas/{area_id}", response_model=AreaOut)
async def update_area(
    area_id: uuid.UUID,
    payload: AreaUpdateIn,
    _: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_session),
):
    area = await session.get(Area, area_id)
    if area is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy khu vực.")
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=422, detail="Cần cung cấp ít nhất một trường để cập nhật.")
    for field, value in changes.items():
        setattr(area, field, value.strip() if field == "name" and value is not None else value)
    await _commit_or_conflict(session, "Slug khu vực đã tồn tại hoặc khu vực cha không hợp lệ.")
    await session.refresh(area)
    return area


@geocoding_router.get("/search")
async def search_address(
    q: str = Query(min_length=3, max_length=240),
):
    global _last_nominatim_request
    normalized_query = " ".join(q.split())
    cache_key = normalized_query.casefold()
    cached = _geocode_cache.get(cache_key)
    now = monotonic_time.monotonic()
    for expired_key in [key for key, value in _geocode_cache.items() if value[0] <= now]:
        _geocode_cache.pop(expired_key, None)
    if cached is not None and cached[0] > now:
        return {"results": cached[1], "attribution": "© OpenStreetMap contributors"}

    async with _geocode_lock:
        now = monotonic_time.monotonic()
        cached = _geocode_cache.get(cache_key)
        if cached is not None and cached[0] > now:
            return {"results": cached[1], "attribution": "© OpenStreetMap contributors"}
        delay = 1.0 - (now - _last_nominatim_request)
        if delay > 0:
            await asyncio.sleep(delay)
        try:
            async with httpx.AsyncClient(
                timeout=8.0,
                headers={"User-Agent": settings.nominatim_user_agent},
            ) as client:
                response = await client.get(
                    "https://nominatim.openstreetmap.org/search",
                    params={"q": normalized_query, "format": "jsonv2", "limit": 5},
                )
                response.raise_for_status()
                data = response.json()
        except (httpx.HTTPError, ValueError) as error:
            raise HTTPException(
                status_code=502, detail="Không thể tìm địa chỉ với Nominatim lúc này."
            ) from error
        finally:
            _last_nominatim_request = monotonic_time.monotonic()
        if not isinstance(data, list):
            raise HTTPException(status_code=502, detail="Nominatim trả về dữ liệu không hợp lệ.")
        results = [
            {
                "display_name": item["display_name"],
                "lat": float(item["lat"]),
                "lng": float(item["lon"]),
            }
            for item in data
            if "display_name" in item and "lat" in item and "lon" in item
        ]
        _geocode_cache[cache_key] = (monotonic_time.monotonic() + _GEOCODE_CACHE_SECONDS, results)
        return {"results": results, "attribution": "© OpenStreetMap contributors"}


@geocoding_router.get("/suggest")
async def suggest_addresses(
    q: str = Query(min_length=3, max_length=240),
):
    global _last_photon_request
    normalized_query = " ".join(q.split())
    cache_key = normalized_query.casefold()
    cached = _photon_cache.get(cache_key)
    now = monotonic_time.monotonic()
    for expired_key in [key for key, value in _photon_cache.items() if value[0] <= now]:
        _photon_cache.pop(expired_key, None)
    if cached is not None and cached[0] > now:
        return {"results": cached[1], "attribution": "© OpenStreetMap contributors"}

    async with _photon_lock:
        now = monotonic_time.monotonic()
        cached = _photon_cache.get(cache_key)
        if cached is not None and cached[0] > now:
            return {"results": cached[1], "attribution": "© OpenStreetMap contributors"}
        delay = 1.0 - (now - _last_photon_request)
        if delay > 0:
            await asyncio.sleep(delay)
        try:
            async with httpx.AsyncClient(
                timeout=8.0,
                headers={"User-Agent": settings.nominatim_user_agent},
            ) as client:
                response = await client.get(
                    "https://photon.komoot.io/api/",
                    params={
                        "q": normalized_query,
                        "lat": 20.9955,
                        "lon": 105.9455,
                        "limit": 5,
                    },
                )
                response.raise_for_status()
                data = response.json()
        except (httpx.HTTPError, ValueError) as error:
            raise HTTPException(
                status_code=502, detail="Không thể tải gợi ý địa chỉ từ Photon lúc này."
            ) from error
        finally:
            _last_photon_request = monotonic_time.monotonic()
        if not isinstance(data, dict) or not isinstance(data.get("features"), list):
            raise HTTPException(status_code=502, detail="Photon trả về dữ liệu không hợp lệ.")

        results = []
        for feature in data["features"]:
            if not isinstance(feature, dict):
                continue
            geometry = feature.get("geometry")
            properties = feature.get("properties")
            coordinates = geometry.get("coordinates") if isinstance(geometry, dict) else None
            if (
                not isinstance(coordinates, list)
                or len(coordinates) < 2
                or not isinstance(properties, dict)
            ):
                continue
            try:
                lng, lat = float(coordinates[0]), float(coordinates[1])
            except (TypeError, ValueError):
                continue
            if not (-180 <= lng <= 180 and -90 <= lat <= 90):
                continue
            parts = []
            for field in (
                "name",
                "housenumber",
                "street",
                "district",
                "city",
                "locality",
                "county",
                "state",
                "postcode",
                "country",
            ):
                value = properties.get(field)
                if isinstance(value, str) and value.strip() and value.strip() not in parts:
                    parts.append(value.strip())
            display_name = ", ".join(parts)
            if display_name:
                results.append(
                    {"display_name": display_name, "lat": lat, "lng": lng}
                )

        _photon_cache[cache_key] = (
            monotonic_time.monotonic() + _PHOTON_CACHE_SECONDS,
            results,
        )
        return {"results": results, "attribution": "© OpenStreetMap contributors"}
