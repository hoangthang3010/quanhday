import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_session
from app.models import Area, Business, BusinessSuggestion, Category
from app.schemas.public import (
    AreaOut,
    BusinessEditProposalIn,
    BusinessOut,
    BusinessPage,
    BusinessProposalCreateIn,
    BusinessSuggestionCreatedOut,
    CategoryOut,
    MenuItemOut,
)
from app.services.businesses import get_business, get_menu, list_businesses

router = APIRouter()


async def _validate_proposal_taxonomy(
    session: AsyncSession, category_id: uuid.UUID, area_id: uuid.UUID
) -> None:
    category = await session.scalar(
        select(Category.id).where(
            Category.id == category_id,
            Category.is_active.is_(True),
            Category.coming_soon.is_(False),
        )
    )
    area = await session.scalar(select(Area.id).where(Area.id == area_id))
    if category is None:
        raise HTTPException(status_code=422, detail="Danh mục không tồn tại hoặc chưa mở.")
    if area is None:
        raise HTTPException(status_code=422, detail="Khu vực không tồn tại.")


@router.post(
    "/business-suggestions",
    response_model=BusinessSuggestionCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
async def suggest_business(
    payload: BusinessProposalCreateIn,
    session: AsyncSession = Depends(get_session),
):
    await _validate_proposal_taxonomy(session, payload.category_id, payload.area_id)
    data = payload.model_dump(
        mode="json",
        exclude={"submitter_name", "submitter_contact", "note"},
    )
    suggestion = BusinessSuggestion(
        kind="new_business",
        payload=data,
        submitter_name=payload.submitter_name,
        submitter_contact=payload.submitter_contact,
        note=payload.note,
    )
    session.add(suggestion)
    await session.commit()
    await session.refresh(suggestion)
    return {"id": suggestion.id, "status": suggestion.status}


@router.post(
    "/businesses/{slug}/suggestions",
    response_model=BusinessSuggestionCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
async def suggest_business_edit(
    slug: str,
    payload: BusinessEditProposalIn,
    session: AsyncSession = Depends(get_session),
):
    business = await session.scalar(
        select(Business).where(
            Business.slug == slug,
            Business.status == "approved",
            Business.deleted_at.is_(None),
        )
    )
    if business is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cơ sở.")
    changes = payload.model_dump(
        mode="json",
        exclude_unset=True,
        exclude={"submitter_name", "submitter_contact", "note"},
    )
    category_id = changes.get("category_id", business.category_id)
    area_id = changes.get("area_id", business.area_id)
    if category_id is None or area_id is None:
        raise HTTPException(status_code=422, detail="Danh mục và khu vực không được để trống.")
    await _validate_proposal_taxonomy(session, uuid.UUID(str(category_id)), uuid.UUID(str(area_id)))
    suggestion = BusinessSuggestion(
        kind="edit_business",
        business_id=business.id,
        payload=changes,
        submitter_name=payload.submitter_name,
        submitter_contact=payload.submitter_contact,
        note=payload.note,
    )
    session.add(suggestion)
    await session.commit()
    await session.refresh(suggestion)
    return {"id": suggestion.id, "status": suggestion.status}


@router.get("/categories", response_model=list[CategoryOut])
async def categories(session: AsyncSession = Depends(get_session)):
    result = await session.scalars(
        select(Category).where(Category.is_active.is_(True)).order_by(Category.sort_order, Category.name)
    )
    return list(result)


@router.get("/areas", response_model=list[AreaOut])
async def areas(session: AsyncSession = Depends(get_session)):
    result = await session.scalars(select(Area).order_by(Area.name))
    return list(result)


@router.get("/businesses", response_model=BusinessPage)
async def businesses(
    session: AsyncSession = Depends(get_session),
    category: Optional[str] = None,
    area: Optional[str] = None,
    sub_area: Optional[str] = None,
    q: Optional[str] = Query(None, max_length=160),
    min_price: Optional[int] = Query(None, ge=0),
    max_price: Optional[int] = Query(None, ge=0),
    price_level: Optional[int] = Query(None, ge=1, le=4),
    open_now: Optional[bool] = None,
    has_location: Optional[bool] = None,
    lat: Optional[float] = Query(None, ge=-90, le=90),
    lng: Optional[float] = Query(None, ge=-180, le=180),
    radius_m: Optional[int] = Query(None, ge=1, le=100000),
    west: Optional[float] = Query(None, ge=-180, le=180),
    south: Optional[float] = Query(None, ge=-90, le=90),
    east: Optional[float] = Query(None, ge=-180, le=180),
    north: Optional[float] = Query(None, ge=-90, le=90),
    sort: str = Query("name", pattern="^(name|newest|distance)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    if (lat is None) != (lng is None):
        raise HTTPException(status_code=422, detail="lat và lng phải được truyền cùng nhau.")
    if radius_m is not None and lat is None:
        raise HTTPException(status_code=422, detail="radius_m yêu cầu cả lat và lng.")
    if lat is not None and radius_m is None and sort == "distance":
        raise HTTPException(status_code=422, detail="sort=distance yêu cầu radius_m.")
    bbox = (west, south, east, north)
    if any(value is not None for value in bbox) and not all(value is not None for value in bbox):
        raise HTTPException(status_code=422, detail="bbox cần đủ west, south, east và north.")
    if all(value is not None for value in bbox) and (west >= east or south >= north):
        raise HTTPException(status_code=422, detail="bbox không hợp lệ.")
    if min_price is not None and max_price is not None and min_price > max_price:
        raise HTTPException(status_code=422, detail="min_price không được lớn hơn max_price.")

    return await list_businesses(
        session,
        category=category,
        area=area,
        sub_area=sub_area,
        q=q,
        min_price=min_price,
        max_price=max_price,
        price_level=price_level,
        open_now=open_now,
        has_location=has_location,
        lat=lat,
        lng=lng,
        radius_m=radius_m,
        west=west,
        south=south,
        east=east,
        north=north,
        sort="distance" if sort == "distance" else sort,
        page=page,
        page_size=page_size,
    )


@router.get("/businesses/{slug}", response_model=BusinessOut)
async def business_detail(slug: str, session: AsyncSession = Depends(get_session)):
    business = await get_business(session, slug)
    if business is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cơ sở.")
    return business


@router.get("/businesses/{business_id}/menu", response_model=list[MenuItemOut])
async def business_menu(business_id: uuid.UUID, session: AsyncSession = Depends(get_session)):
    menu = await get_menu(session, business_id)
    if menu is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cơ sở.")
    return menu
