import argparse
import asyncio
import csv
import sys
from pathlib import Path
from typing import Optional

from geoalchemy2 import WKTElement
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import SessionLocal
from app.models import Business
from app.services.seed_import import (
    MISSING_COORDINATES,
    SeedValidationError,
    is_outside_ocean_park,
    parse_coordinates,
)


def load_updates(path: Path) -> list[dict[str, Optional[float]]]:
    try:
        with path.open(encoding="utf-8-sig", newline="") as file:
            reader = csv.DictReader(file)
            if reader.fieldnames is None or set(reader.fieldnames) != {"slug", "lat", "lng"}:
                raise SeedValidationError("CSV tọa độ cần đúng ba cột: slug,lat,lng.")
            updates = []
            seen = set()
            for line, row in enumerate(reader, start=2):
                slug = (row.get("slug") or "").strip()
                if not slug:
                    raise SeedValidationError(f"Dòng {line}: slug không được để trống.")
                if slug in seen:
                    raise SeedValidationError(f"Dòng {line}: slug {slug!r} bị lặp.")
                seen.add(slug)
                lat_text = (row.get("lat") or "").strip().lower()
                lng_text = (row.get("lng") or "").strip().lower()
                if lat_text in MISSING_COORDINATES or lng_text in MISSING_COORDINATES:
                    updates.append({"slug": slug, "lat": None, "lng": None})
                    continue
                lat, lng = parse_coordinates(row.get("lat"), row.get("lng"), line, slug)
                if lat is None or lng is None:
                    updates.append({"slug": slug, "lat": None, "lng": None})
                    continue
                updates.append({"slug": slug, "lat": lat, "lng": lng})
            return updates
    except OSError as error:
        raise SeedValidationError(f"Không đọc được CSV {path}: {error}")


async def update_records(updates: list[dict[str, Optional[float]]], session: AsyncSession):
    updated = skipped = 0
    for row in updates:
        business = await session.scalar(select(Business).where(Business.slug == row["slug"]))
        if business is None:
            raise SeedValidationError(f"Không tìm thấy cơ sở slug={row['slug']!r}.")
        if row["lat"] is None:
            skipped += 1
            continue
        business.location = WKTElement(f"POINT({row['lng']} {row['lat']})", srid=4326)
        updated += 1
    await session.commit()
    return {"total": len(updates), "updated": updated, "skipped": skipped}


async def run(path: Path):
    updates = load_updates(path)
    for row in updates:
        if (
            row["lat"] is not None
            and row["lng"] is not None
            and is_outside_ocean_park(row["lat"], row["lng"])
        ):
            print(
                f"Cảnh báo: {row['slug']} có tọa độ ngoài vùng Ocean Park; "
                "hãy kiểm tra có nhập ngược lat/lng không.",
                file=sys.stderr,
            )
    async with SessionLocal() as session:
        return await update_records(updates, session)


def main():
    parser = argparse.ArgumentParser(description="Chỉ cập nhật tọa độ cơ sở từ CSV")
    parser.add_argument("file", type=Path, help="CSV có cột slug,lat,lng")
    args = parser.parse_args()
    try:
        summary = asyncio.run(run(args.file))
    except SeedValidationError as error:
        print(f"Lỗi cập nhật tọa độ: {error}", file=sys.stderr)
        raise SystemExit(2)
    print(
        f"Cập nhật tọa độ hoàn tất: tổng={summary['total']}, "
        f"cập nhật={summary['updated']}, bỏ qua={summary['skipped']}"
    )


if __name__ == "__main__":
    main()
