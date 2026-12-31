import uuid
from datetime import datetime
from typing import Any, Optional
from zoneinfo import ZoneInfo

from geoalchemy2 import Geometry, WKTElement
from sqlalchemy import and_, cast, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Area, Business, BusinessHour, BusinessImage, Category, MenuItem
from app.schemas.public import BusinessOut, HoursOut, ImageOut, OpeningStatus


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _descendant_ids(model: Any, slug: str):
    tree = select(model.id).where(model.slug == slug).cte(recursive=True)
    child = select(model.id).join(tree, model.parent_id == tree.c.id)
    return tree.union_all(child)


def _open_now_condition(now: datetime):
    current_time = now.time().replace(tzinfo=None)
    today = now.weekday()
    yesterday = (today - 1) % 7
    normal_interval = and_(
        BusinessHour.weekday == today,
        BusinessHour.opens_at <= current_time,
        BusinessHour.closes_at > current_time,
        BusinessHour.closes_at > BusinessHour.opens_at,
    )
    overnight_today = and_(
        BusinessHour.weekday == today,
        BusinessHour.closes_at <= BusinessHour.opens_at,
        BusinessHour.opens_at <= current_time,
    )
    overnight_yesterday = and_(
        BusinessHour.weekday == yesterday,
        BusinessHour.closes_at <= BusinessHour.opens_at,
        BusinessHour.closes_at > current_time,
    )
    return select(BusinessHour.id).where(
        BusinessHour.business_id == Business.id,
        or_(normal_interval, overnight_today, overnight_yesterday),
    ).exists()


def _opens_later_today_condition(now: datetime):
    return select(BusinessHour.id).where(
        BusinessHour.business_id == Business.id,
        BusinessHour.weekday == now.weekday(),
        BusinessHour.opens_at > now.time().replace(tzinfo=None),
    ).exists()


def _has_no_hours_condition():
    return ~select(BusinessHour.id).where(BusinessHour.business_id == Business.id).exists()


def _is_open_now(hours: list[BusinessHour], now: datetime) -> Optional[bool]:
    if not hours:
        return None

    current_time = now.time().replace(tzinfo=None)
    today = now.weekday()
    yesterday = (today - 1) % 7
    for interval in hours:
        if interval.weekday == today:
            if interval.closes_at > interval.opens_at:
                if interval.opens_at <= current_time < interval.closes_at:
                    return True
            elif interval.opens_at <= current_time:
                return True
        elif (
            interval.weekday == yesterday
            and interval.closes_at <= interval.opens_at
            and interval.closes_at > current_time
        ):
            return True
    return False


def _opening_status(hours: list[BusinessHour], now: datetime) -> OpeningStatus:
    is_open_now = _is_open_now(hours, now)
    if is_open_now is None:
        return "unknown"
    if is_open_now:
        return "open"

    current_time = now.time().replace(tzinfo=None)
    if any(
        interval.weekday == now.weekday() and interval.opens_at > current_time
        for interval in hours
    ):
        return "not_yet_open"
    return "closed"


async def list_businesses(
    session: AsyncSession,
    *,
    category: Optional[str] = None,
    area: Optional[str] = None,
    sub_area: Optional[str] = None,
    q: Optional[str] = None,
    menu_q: Optional[str] = None,
    min_price: Optional[int] = None,
    max_price: Optional[int] = None,
    price_level: Optional[int] = None,
    open_now: Optional[bool] = None,
    has_location: Optional[bool] = None,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    radius_m: Optional[int] = None,
    west: Optional[float] = None,
    south: Optional[float] = None,
    east: Optional[float] = None,
    north: Optional[float] = None,
    sort: str = "name",
    page: int = 1,
    page_size: int = 20,
) -> dict[str, Any]:
    base_conditions = [
        Business.status == "approved",
        Business.deleted_at.is_(None),
        Business.permanently_closed.is_(False),
    ]
    if category:
        matching_category_ids = select(_descendant_ids(Category, category).c.id)
        base_conditions.append(
            or_(
                Business.category_id.in_(matching_category_ids),
                Business.categories.any(Category.id.in_(matching_category_ids)),
            )
        )
    if area:
        base_conditions.append(Business.area_id.in_(select(_descendant_ids(Area, area).c.id)))
    if sub_area:
        base_conditions.append(Business.sub_area_text.ilike(f"%{_escape_like(sub_area)}%", escape="\\"))
    if q:
        pattern = f"%{_escape_like(q.strip())}%"
        menu_match = select(MenuItem.id).where(
            MenuItem.business_id == Business.id,
            MenuItem.is_active.is_(True),
            or_(
                MenuItem.name.ilike(pattern, escape="\\"),
                MenuItem.description.ilike(pattern, escape="\\"),
                MenuItem.category_name.ilike(pattern, escape="\\"),
            ),
        ).exists()
        base_conditions.append(
            or_(
                Business.name.ilike(pattern, escape="\\"),
                Business.description.ilike(pattern, escape="\\"),
                Business.address.ilike(pattern, escape="\\"),
                menu_match,
            )
        )
    if menu_q:
        pattern = f"%{_escape_like(menu_q.strip())}%"
        base_conditions.append(
            select(MenuItem.id)
            .where(
                MenuItem.business_id == Business.id,
                MenuItem.is_active.is_(True),
                or_(
                    MenuItem.name.ilike(pattern, escape="\\"),
                    MenuItem.description.ilike(pattern, escape="\\"),
                    MenuItem.category_name.ilike(pattern, escape="\\"),
                ),
            )
            .exists()
        )
    if price_level is not None:
        base_conditions.append(Business.price_level == price_level)
    if min_price is not None or max_price is not None:
        menu_conditions = [MenuItem.business_id == Business.id, MenuItem.is_active.is_(True)]
        if min_price is not None:
            menu_conditions.append(MenuItem.price >= min_price)
        if max_price is not None:
            menu_conditions.append(MenuItem.price <= max_price)
        base_conditions.append(select(MenuItem.id).where(*menu_conditions).exists())
    now = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh"))
    base_conditions.append(
        or_(
            _open_now_condition(now),
            _opens_later_today_condition(now),
            _has_no_hours_condition(),
        )
    )
    if open_now:
        base_conditions.append(_open_now_condition(now))

    spatial_conditions = []
    if has_location is not None:
        spatial_conditions.append(Business.has_location.is_(has_location))
    if lat is not None and lng is not None and radius_m is not None:
        point = func.ST_SetSRID(func.ST_MakePoint(lng, lat), 4326)
        spatial_conditions.append(
            and_(
                Business.location.is_not(None),
                func.ST_DWithin(Business.location, cast(point, type_=Business.location.type), radius_m),
            )
        )
    if west is not None and south is not None and east is not None and north is not None:
        envelope = func.ST_MakeEnvelope(west, south, east, north, 4326)
        spatial_conditions.append(
            and_(
                Business.location.is_not(None),
                func.ST_Intersects(cast(Business.location, Geometry(srid=4326)), envelope),
            )
        )

    filters = base_conditions + spatial_conditions
    location_geometry = cast(Business.location, Geometry(geometry_type="POINT", srid=4326))
    latitude = func.ST_Y(location_geometry).label("lat")
    longitude = func.ST_X(location_geometry).label("lng")
    columns = (
        Business,
        Category.slug.label("category_slug"),
        Category.name.label("category_name"),
        Area.slug.label("area_slug"),
        latitude,
        longitude,
        select(func.min(MenuItem.price))
        .where(MenuItem.business_id == Business.id, MenuItem.is_active.is_(True))
        .scalar_subquery()
        .label("menu_min_price"),
        select(func.max(MenuItem.price))
        .where(MenuItem.business_id == Business.id, MenuItem.is_active.is_(True))
        .scalar_subquery()
        .label("menu_max_price"),
    )
    statement = (
        select(*columns)
        .options(
            selectinload(Business.hours),
            selectinload(Business.links),
            selectinload(Business.categories),
        )
        .join(Category, Category.id == Business.category_id)
        .join(Area, Area.id == Business.area_id)
        .where(*filters)
    )
    count_statement = select(func.count(Business.id)).select_from(Business).where(*filters)
    total = await session.scalar(count_statement)

    missing_location_count = await session.scalar(
        select(func.count(Business.id))
        .select_from(Business)
        .where(*base_conditions, Business.location.is_(None))
    )

    distance = None
    if lat is not None and lng is not None:
        point = func.ST_SetSRID(func.ST_MakePoint(lng, lat), 4326)
        distance = func.ST_Distance(Business.location, cast(point, type_=Business.location.type))
    if sort == "distance" and distance is not None:
        statement = statement.order_by(distance.asc().nulls_last(), Business.name.asc())
    elif sort == "name":
        statement = statement.order_by(Business.name.asc())
    else:
        statement = statement.order_by(Business.created_at.desc())

    rows = (await session.execute(statement.offset((page - 1) * page_size).limit(page_size))).all()
    output = []
    for (
        business,
        category_slug,
        category_name,
        area_slug,
        lat_value,
        lng_value,
        menu_min_price,
        menu_max_price,
    ) in rows:
        output.append(
            BusinessOut(
                id=business.id,
                slug=business.slug,
                name=business.name,
                description=business.description,
                address=business.address,
                sub_area=business.sub_area_text,
                category_slug=category_slug,
                category_name=category_name,
                category_ids=business.category_ids,
                area_slug=area_slug,
                phone=business.phone,
                zalo=business.zalo,
                facebook=business.facebook,
                website=business.website,
                price_level=business.price_level,
                price_min=business.price_min,
                price_max=business.price_max,
                menu_min_price=menu_min_price,
                menu_max_price=menu_max_price,
                service_modes=business.service_modes or [],
                delivery_available=business.delivery_available,
                delivery_info=business.delivery_info,
                permanently_closed=business.permanently_closed,
                links=business.links,
                is_open_now=(
                    False
                    if business.permanently_closed
                    else _is_open_now(business.hours, now)
                ),
                opening_status=(
                    "closed"
                    if business.permanently_closed
                    else _opening_status(business.hours, now)
                ),
                lat=float(lat_value) if lat_value is not None else None,
                lng=float(lng_value) if lng_value is not None else None,
                has_location=business.has_location,
            )
        )

    return {
        "items": output,
        "total": total or 0,
        "page": page,
        "page_size": page_size,
        "missing_location_count": missing_location_count or 0,
    }


async def get_business(session: AsyncSession, slug: str) -> Optional[BusinessOut]:
    location_geometry = cast(Business.location, Geometry(geometry_type="POINT", srid=4326))
    row = (
        await session.execute(
            select(
                Business,
                Category.slug.label("category_slug"),
                Category.name.label("category_name"),
                Area.slug.label("area_slug"),
                func.ST_Y(location_geometry).label("lat"),
                func.ST_X(location_geometry).label("lng"),
                select(func.min(MenuItem.price))
                .where(MenuItem.business_id == Business.id, MenuItem.is_active.is_(True))
                .scalar_subquery()
                .label("menu_min_price"),
                select(func.max(MenuItem.price))
                .where(MenuItem.business_id == Business.id, MenuItem.is_active.is_(True))
                .scalar_subquery()
                .label("menu_max_price"),
            )
            .options(
                selectinload(Business.hours),
                selectinload(Business.images),
                selectinload(Business.links),
                selectinload(Business.categories),
            )
            .join(Category, Category.id == Business.category_id)
            .join(Area, Area.id == Business.area_id)
            .where(
                Business.slug == slug,
                Business.status == "approved",
                Business.deleted_at.is_(None),
                Business.permanently_closed.is_(False),
            )
        )
    ).first()
    if row is None:
        return None

    (
        business,
        category_slug,
        category_name,
        area_slug,
        lat,
        lng,
        menu_min_price,
        menu_max_price,
    ) = row
    now = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh"))
    return BusinessOut(
        id=business.id,
        slug=business.slug,
        name=business.name,
        description=business.description,
        address=business.address,
        sub_area=business.sub_area_text,
        category_slug=category_slug,
        category_name=category_name,
        category_ids=business.category_ids,
        area_slug=area_slug,
        phone=business.phone,
        zalo=business.zalo,
        facebook=business.facebook,
        website=business.website,
        price_level=business.price_level,
        price_min=business.price_min,
        price_max=business.price_max,
        menu_min_price=menu_min_price,
        menu_max_price=menu_max_price,
        service_modes=business.service_modes or [],
        delivery_available=business.delivery_available,
        delivery_info=business.delivery_info,
        permanently_closed=business.permanently_closed,
        links=business.links,
        is_open_now=(
            False if business.permanently_closed else _is_open_now(business.hours, now)
        ),
        opening_status=(
            "closed"
            if business.permanently_closed
            else _opening_status(business.hours, now)
        ),
        lat=float(lat) if lat is not None else None,
        lng=float(lng) if lng is not None else None,
        has_location=business.has_location,
        hours=[HoursOut.model_validate(hour) for hour in business.hours],
        images=[ImageOut.model_validate(image) for image in business.images],
    )


async def get_menu(session: AsyncSession, business_id: uuid.UUID):
    exists = await session.scalar(
        select(Business.id).where(
            Business.id == business_id,
            Business.status == "approved",
            Business.deleted_at.is_(None),
            Business.permanently_closed.is_(False),
        )
    )
    if exists is None:
        return None
    result = await session.scalars(
        select(MenuItem)
        .where(MenuItem.business_id == business_id, MenuItem.is_active.is_(True))
        .order_by(MenuItem.sort_order, MenuItem.name)
    )
    return list(result)
