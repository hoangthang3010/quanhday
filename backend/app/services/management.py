import uuid
from typing import Any, Optional

from geoalchemy2 import Geometry, WKTElement
from sqlalchemy import cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Area, Business, BusinessHour, BusinessImage, BusinessLink, Category
from app.schemas.management import BusinessManageOut


def location_point(lat: Optional[float], lng: Optional[float]) -> Optional[WKTElement]:
    if lat is None or lng is None:
        return None
    return WKTElement(f"POINT({lng} {lat})", srid=4326)


def managed_business_statement():
    geometry = cast(Business.location, Geometry(geometry_type="POINT", srid=4326))
    return (
        select(
            Business,
            Category.slug.label("category_slug"),
            Category.name.label("category_name"),
            Area.slug.label("area_slug"),
            Area.name.label("area_name"),
            func.ST_Y(geometry).label("lat"),
            func.ST_X(geometry).label("lng"),
        )
        .join(Category, Category.id == Business.category_id)
        .join(Area, Area.id == Business.area_id)
        .options(
            selectinload(Business.hours),
            selectinload(Business.images),
            selectinload(Business.links),
            selectinload(Business.categories),
        )
        .where(Business.deleted_at.is_(None))
    )


def serialize_managed_business(row: Any) -> BusinessManageOut:
    business, category_slug, category_name, area_slug, area_name, lat, lng = row
    return BusinessManageOut(
        id=business.id,
        slug=business.slug,
        name=business.name,
        description=business.description,
        address=business.address,
        sub_area=business.sub_area_text,
        category_id=business.category_id,
        category_ids=business.category_ids,
        category_slug=category_slug,
        category_name=category_name,
        area_id=business.area_id,
        area_slug=area_slug,
        area_name=area_name,
        phone=business.phone,
        zalo=business.zalo,
        facebook=business.facebook,
        website=business.website,
        price_level=business.price_level,
        price_min=business.price_min,
        price_max=business.price_max,
        service_modes=business.service_modes or [],
        delivery_available=business.delivery_available,
        delivery_info=business.delivery_info,
        permanently_closed=business.permanently_closed,
        links=business.links,
        status=business.status,
        lat=float(lat) if lat is not None else None,
        lng=float(lng) if lng is not None else None,
        has_location=business.has_location,
        hours=business.hours,
        images=business.images,
    )


async def get_managed_business(
    session: AsyncSession,
    business_id: uuid.UUID,
    *,
    owner_id: Optional[uuid.UUID] = None,
) -> Optional[BusinessManageOut]:
    statement = managed_business_statement().where(Business.id == business_id)
    if owner_id is not None:
        statement = statement.where(Business.owner_id == owner_id)
    row = (await session.execute(statement)).first()
    return serialize_managed_business(row) if row is not None else None


async def get_business_for_owner(
    session: AsyncSession, business_id: uuid.UUID, owner_id: Optional[uuid.UUID]
) -> Optional[Business]:
    statement = (
        select(Business)
        .options(
            selectinload(Business.hours),
            selectinload(Business.images),
            selectinload(Business.links),
            selectinload(Business.menu_items),
            selectinload(Business.categories),
        )
    )
    conditions = [Business.id == business_id, Business.deleted_at.is_(None)]
    if owner_id is not None:
        conditions.append(Business.owner_id == owner_id)
    return await session.scalar(statement.where(*conditions))


async def list_managed_businesses(
    session: AsyncSession,
    *,
    owner_id: Optional[uuid.UUID] = None,
    status: Optional[str] = None,
    has_location: Optional[bool] = None,
    page: int = 1,
    page_size: int = 30,
) -> dict[str, Any]:
    statement = managed_business_statement()
    count = select(func.count(Business.id)).where(Business.deleted_at.is_(None))
    if owner_id is not None:
        statement = statement.where(Business.owner_id == owner_id)
        count = count.where(Business.owner_id == owner_id)
    if status is not None:
        statement = statement.where(Business.status == status)
        count = count.where(Business.status == status)
    if has_location is not None:
        statement = statement.where(Business.has_location.is_(has_location))
        count = count.where(Business.has_location.is_(has_location))

    total = await session.scalar(count)
    rows = (
        await session.execute(
            statement.order_by(Business.updated_at.desc(), Business.name.asc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()
    return {
        "items": [serialize_managed_business(row) for row in rows],
        "total": total or 0,
        "page": page,
        "page_size": page_size,
    }


def replace_hours(business: Business, hours: list[Any]) -> None:
    business.hours = [
        BusinessHour(
            weekday=item.weekday,
            opens_at=item.opens_at,
            closes_at=item.closes_at,
        )
        for item in hours
    ]


def replace_images(business: Business, images: list[Any]) -> None:
    business.images = [
        BusinessImage(
            image_url=item.image_url,
            alt_text=item.alt_text,
            sort_order=item.sort_order,
        )
        for item in images
    ]


def replace_links(business: Business, links: list[Any]) -> None:
    business.links = [
        BusinessLink(
            kind=item.kind,
            label=item.label.strip(),
            url=item.url,
            sort_order=item.sort_order,
        )
        for item in links
    ]
