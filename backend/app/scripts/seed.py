import argparse
import asyncio
import json
import sys
from pathlib import Path
from typing import Any
from uuid import UUID

from geoalchemy2 import Geometry, WKTElement
from sqlalchemy import cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import SessionLocal
from app.models import Area, Business, BusinessHour, BusinessImage, Category, MenuItem
from app.services.seed_import import (
    CATEGORY_NAMES,
    LEGACY_COMING_SOON_CATEGORIES,
    SERVICE_CATEGORY_GROUPS,
    SeedValidationError,
    is_outside_ocean_park,
    validate_records,
)


def load_records(path: Path) -> list[dict[str, Any]]:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise SeedValidationError(f"Không đọc được JSON {path}: {error}")
    return validate_records(raw)


async def _get_or_create_category(session: AsyncSession, slug: str) -> Category:
    category = await session.scalar(select(Category).where(Category.slug == slug))
    if category is not None:
        return category
    raise SeedValidationError(f"Danh mục {slug!r} chưa có trong taxonomy seed.")


async def _get_or_create_area(session: AsyncSession, slug: str) -> Area:
    area = await session.scalar(select(Area).where(Area.slug == slug))
    if area is None:
        area = Area(slug=slug, name="Ocean Park" if slug == "ocean-park" else slug.replace("-", " ").title())
        session.add(area)
        await session.flush()
    return area


async def _find_category(session: AsyncSession, slug: str) -> Category | None:
    return await session.scalar(select(Category).where(Category.slug == slug))


async def _ensure_category(
    session: AsyncSession,
    slug: str,
    name: str,
    sort_order: int,
    parent_id: UUID | None = None,
    *,
    preserve_parent: bool = False,
) -> Category:
    category = await _find_category(session, slug)
    if category is None:
        category = Category(
            slug=slug,
            name=name,
            parent_id=parent_id,
            is_active=True,
            coming_soon=False,
            sort_order=sort_order,
        )
        session.add(category)
        await session.flush()
        return category

    category.name = name
    category.is_active = True
    category.coming_soon = False
    category.sort_order = sort_order
    if not preserve_parent:
        category.parent_id = parent_id
    return category


async def _ensure_category_catalog(session: AsyncSession) -> None:
    food_root = await _find_category(session, "an-uong")
    if food_root is None:
        food_root = Category(slug="an-uong", name="Ăn uống", sort_order=1)
        session.add(food_root)
        await session.flush()
    else:
        food_root.name = "Ăn uống"
        food_root.is_active = True
        food_root.coming_soon = False
        food_root.sort_order = 1

    for index, (slug, name) in enumerate(CATEGORY_NAMES.items(), start=1):
        await _ensure_category(
            session,
            slug,
            name,
            10 + index,
            food_root.id,
            preserve_parent=True,
        )

    for parent_order, (parent_slug, parent_name, children) in enumerate(
        SERVICE_CATEGORY_GROUPS, start=2
    ):
        parent = await _ensure_category(
            session,
            parent_slug,
            parent_name,
            parent_order,
        )
        for child_order, (child_slug, child_name) in enumerate(children, start=1):
            await _ensure_category(
                session,
                child_slug,
                child_name,
                parent_order * 100 + child_order,
                parent.id,
            )

    for slug in LEGACY_COMING_SOON_CATEGORIES:
        category = await _find_category(session, slug)
        if category is not None:
            category.coming_soon = False
            category.is_active = False


async def _same_record(session: AsyncSession, business: Business, row: dict[str, Any]) -> bool:
    category = await session.scalar(select(Category).where(Category.id == business.category_id))
    area = await session.scalar(select(Area).where(Area.id == business.area_id))
    if category is None or area is None:
        return False
    coordinate_row = (
        await session.execute(
            select(
                func.ST_Y(cast(Business.location, Geometry(srid=4326))),
                func.ST_X(cast(Business.location, Geometry(srid=4326))),
            ).where(Business.id == business.id)
        )
    ).one()
    existing_lat, existing_lng = coordinate_row
    if row["lat"] is None:
        # A seed with no coordinates must not erase a point added later by an owner/admin.
        location_matches = True
    else:
        location_matches = (
            existing_lat is not None
            and existing_lng is not None
            and abs(float(existing_lat) - row["lat"]) < 1e-9
            and abs(float(existing_lng) - row["lng"]) < 1e-9
        )
    fields_match = (
        business.name == row["name"]
        and category.slug == row["category"]
        and area.slug == row["area"]
        and business.description == row["description"]
        and business.address == row["address"]
        and business.sub_area_text == row["sub_area_text"]
        and business.phone == row["phone"]
        and business.zalo == row["zalo"]
        and business.facebook == row["facebook"]
        and business.website == row["website"]
        and business.price_level == row["price_level"]
        and (business.service_modes or []) == row["service_modes"]
        and business.status == row["status"]
        and location_matches
    )
    if not fields_match:
        return False
    menu_rows = list(
        await session.scalars(
            select(MenuItem).where(MenuItem.business_id == business.id).order_by(MenuItem.sort_order)
        )
    )
    expected_menu = row["menu"]
    if len(menu_rows) != len(expected_menu):
        return False
    for actual, expected in zip(menu_rows, expected_menu):
        if (
            actual.name != expected["name"]
            or actual.description != expected.get("description")
            or actual.price != expected.get("price")
            or actual.image_url != expected.get("image")
        ):
            return False
    image_rows = list(
        await session.scalars(
            select(BusinessImage).where(BusinessImage.business_id == business.id).order_by(BusinessImage.sort_order)
        )
    )
    if [image.image_url for image in image_rows] != row["images"]:
        return False
    hour_rows = list(
        await session.scalars(
            select(BusinessHour).where(BusinessHour.business_id == business.id).order_by(BusinessHour.weekday)
        )
    )
    if len(hour_rows) != len(row["hours"]):
        return False
    return all(
        actual.weekday == expected[0]
        and actual.opens_at == expected[1]
        and actual.closes_at == expected[2]
        for actual, expected in zip(hour_rows, row["hours"])
    )


async def _replace_children(session: AsyncSession, business: Business, row: dict[str, Any]) -> None:
    await session.execute(
        BusinessHour.__table__.delete().where(BusinessHour.business_id == business.id)
    )
    await session.execute(MenuItem.__table__.delete().where(MenuItem.business_id == business.id))
    await session.execute(BusinessImage.__table__.delete().where(BusinessImage.business_id == business.id))
    session.add_all(
        [
            BusinessHour(
                business_id=business.id,
                weekday=weekday,
                opens_at=opens_at,
                closes_at=closes_at,
            )
            for weekday, opens_at, closes_at in row["hours"]
        ]
    )
    session.add_all(
        [
            MenuItem(
                business_id=business.id,
                name=item["name"].strip(),
                description=item.get("description"),
                price=item.get("price"),
                image_url=item.get("image"),
                sort_order=order,
            )
            for order, item in enumerate(row["menu"])
        ]
    )
    session.add_all(
        [
            BusinessImage(business_id=business.id, image_url=image.strip(), sort_order=order)
            for order, image in enumerate(row["images"])
        ]
    )


async def import_records(records: list[dict[str, Any]], session: AsyncSession) -> dict[str, int]:
    summary = {"total": len(records), "added": 0, "updated": 0, "skipped": 0, "without_location": 0}
    await _ensure_category_catalog(session)
    for row in records:
        if row["lat"] is None:
            summary["without_location"] += 1
        category = await _get_or_create_category(session, row["category"])
        area = await _get_or_create_area(session, row["area"])
        business = await session.scalar(select(Business).where(Business.slug == row["slug"]))
        if business is not None and business.admin_modified:
            summary["skipped"] += 1
            continue
        is_new = business is None
        if business is None:
            business = Business(
                slug=row["slug"],
                category_id=category.id,
                area_id=area.id,
                name=row["name"],
            )
            session.add(business)
            await session.flush()
        elif await _same_record(session, business, row):
            summary["skipped"] += 1
            continue

        business.category_id = category.id
        business.categories = [category]
        business.area_id = area.id
        business.name = row["name"]
        business.description = row["description"]
        business.address = row["address"]
        business.sub_area_text = row["sub_area_text"]
        business.phone = row["phone"]
        business.zalo = row["zalo"]
        business.facebook = row["facebook"]
        business.website = row["website"]
        business.price_level = row["price_level"]
        business.service_modes = row["service_modes"]
        business.status = row["status"]
        if row["lat"] is not None:
            # PostGIS point coordinates are longitude first, latitude second.
            business.location = WKTElement(f"POINT({row['lng']} {row['lat']})", srid=4326)
        await _replace_children(session, business, row)
        summary["added" if is_new else "updated"] += 1

    await session.commit()
    return summary


async def run(path: Path) -> dict[str, int]:
    records = load_records(path)
    for row in records:
        if (
            row["area"] == "ocean-park"
            and row["lat"] is not None
            and is_outside_ocean_park(row["lat"], row["lng"])
        ):
            print(
                f"Cảnh báo: {row['slug']} có tọa độ ngoài vùng Ocean Park; "
                "hãy kiểm tra có nhập ngược lat/lng không.",
                file=sys.stderr,
            )
    async with SessionLocal() as session:
        return await import_records(records, session)


def main() -> None:
    parser = argparse.ArgumentParser(description="Idempotent Quanh Đây JSON seed importer")
    parser.add_argument("file", type=Path, help="Đường dẫn JSON seed")
    args = parser.parse_args()
    try:
        summary = asyncio.run(run(args.file))
    except SeedValidationError as error:
        print(f"Lỗi seed: {error}", file=sys.stderr)
        raise SystemExit(2)
    print(
        "Import hoàn tất: "
        f"tổng={summary['total']}, thêm mới={summary['added']}, "
        f"cập nhật={summary['updated']}, bỏ qua={summary['skipped']}, "
        f"chưa có tọa độ={summary['without_location']}"
    )


if __name__ == "__main__":
    main()
