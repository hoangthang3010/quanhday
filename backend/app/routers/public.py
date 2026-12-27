import asyncio
import json
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.exceptions import RequestValidationError
from pytesseract import TesseractError, TesseractNotFoundError
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.datastructures import UploadFile as StarletteUploadFile
from starlette.responses import FileResponse
from starlette.concurrency import run_in_threadpool

from app.db.session import get_session
from app.models import Area, Business, BusinessSuggestion, Category, OcrVocabularyTerm
from app.schemas.public import (
    AreaOut,
    BusinessClosedReportIn,
    BusinessEditProposalIn,
    BusinessOut,
    BusinessPage,
    BusinessProposalCreateIn,
    BusinessQualityComplaintIn,
    BusinessSuggestionCreatedOut,
    CategoryOut,
    MenuItemOut,
    TextCorrectionIn,
    TextCorrectionOut,
)
from app.services.business_media import (
    MAX_BUSINESS_IMAGE_BYTES,
    MAX_BUSINESS_IMAGE_TOTAL_BYTES,
    MAX_BUSINESS_IMAGES,
    InvalidBusinessImageError,
    delete_business_media,
    get_business_media_path,
    store_business_image,
)
from app.services.menu_ocr import InvalidMenuImageError, extract_menu_from_image
from app.services.menu_vocabulary import SERVICE_NAME_BANK, correct_service_name
from app.services.businesses import get_business, get_menu, list_businesses

router = APIRouter()
MAX_MENU_IMAGE_BYTES = 8 * 1024 * 1024
_menu_ocr_lock = asyncio.Lock()
_BUSINESS_IMAGE_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_QUALITY_COMPLAINT_IMAGES = 3


async def _proposal_request_data(
    request: Request,
    schema: (
        type[BusinessProposalCreateIn]
        | type[BusinessEditProposalIn]
        | type[BusinessQualityComplaintIn]
    ),
    *,
    max_images: int = MAX_BUSINESS_IMAGES,
):
    image_uploads: list[tuple[bytes, str]] = []
    if request.headers.get("content-type", "").startswith("multipart/form-data"):
        form = await request.form()
        raw_payload = form.get("payload")
        if not isinstance(raw_payload, str):
            raise HTTPException(status_code=422, detail="Thiếu nội dung đề xuất.")
        try:
            payload_data = json.loads(raw_payload)
        except json.JSONDecodeError as error:
            raise HTTPException(status_code=422, detail="Nội dung đề xuất không hợp lệ.") from error
        uploads = form.getlist("images")
        if len(uploads) > max_images:
            raise HTTPException(
                status_code=413,
                detail=f"Chỉ được tải tối đa {max_images} ảnh.",
            )
        total_bytes = 0
        for upload in uploads:
            if not isinstance(upload, StarletteUploadFile):
                raise HTTPException(status_code=422, detail="Tệp ảnh không hợp lệ.")
            if upload.content_type not in _BUSINESS_IMAGE_CONTENT_TYPES:
                raise HTTPException(
                    status_code=415,
                    detail="Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.",
                )
            content = await upload.read(MAX_BUSINESS_IMAGE_BYTES + 1)
            await upload.close()
            if len(content) > MAX_BUSINESS_IMAGE_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="Mỗi ảnh không được vượt quá 8 MB.",
                )
            total_bytes += len(content)
            if total_bytes > MAX_BUSINESS_IMAGE_TOTAL_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="Tổng dung lượng ảnh không được vượt quá 20 MB.",
                )
            image_uploads.append((content, upload.filename or f"Ảnh {len(image_uploads) + 1}"))
        if not isinstance(payload_data, dict):
            raise HTTPException(status_code=422, detail="Nội dung đề xuất không hợp lệ.")
    else:
        try:
            payload_data = await request.json()
        except (json.JSONDecodeError, ValueError) as error:
            raise HTTPException(status_code=422, detail="Nội dung đề xuất không hợp lệ.") from error

    try:
        payload = schema.model_validate(payload_data)
    except ValidationError as error:
        raise RequestValidationError(error.errors()) from error
    return payload, image_uploads


def _store_proposal_images(image_uploads: list[tuple[bytes, str]]) -> list[dict[str, object]]:
    stored: list[dict[str, object]] = []
    try:
        for index, (content, filename) in enumerate(image_uploads):
            stored.append(store_business_image(content, filename, index))
    except InvalidBusinessImageError:
        delete_business_media([str(item["id"]) for item in stored])
        raise
    return stored


async def _store_proposal_images_async(
    image_uploads: list[tuple[bytes, str]],
) -> list[dict[str, object]]:
    try:
        return await run_in_threadpool(_store_proposal_images, image_uploads)
    except InvalidBusinessImageError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post("/menu-ocr")
async def menu_ocr(
    image: UploadFile = File(...),
    session: AsyncSession = Depends(get_session),
):
    if image.content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=415, detail="Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.")
    if image.size is not None and image.size > MAX_MENU_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Ảnh menu không được vượt quá 8 MB.")
    content = await image.read(MAX_MENU_IMAGE_BYTES + 1)
    if len(content) > MAX_MENU_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Ảnh menu không được vượt quá 8 MB.")
    if not content:
        raise HTTPException(status_code=422, detail="Ảnh menu không có dữ liệu.")

    service_names = tuple(
        await session.scalars(
            select(OcrVocabularyTerm.term).order_by(OcrVocabularyTerm.normalized_term)
        )
    )

    if _menu_ocr_lock.locked():
        raise HTTPException(status_code=503, detail="OCR đang bận. Vui lòng thử lại sau.")
    try:
        async with _menu_ocr_lock:
            return await run_in_threadpool(extract_menu_from_image, content, service_names)
    except InvalidMenuImageError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except TesseractNotFoundError as error:
        raise HTTPException(status_code=503, detail="Dịch vụ OCR chưa được cài đặt.") from error
    except TesseractError as error:
        raise HTTPException(status_code=422, detail="Không thể đọc chữ trong ảnh menu.") from error


@router.post("/text-correction", response_model=TextCorrectionOut)
async def text_correction(
    payload: TextCorrectionIn,
    session: AsyncSession = Depends(get_session),
):
    vocabulary = tuple(
        await session.scalars(
            select(OcrVocabularyTerm.term).order_by(OcrVocabularyTerm.normalized_term)
        )
    )
    corrected = await run_in_threadpool(
        correct_service_name,
        payload.text,
        (*SERVICE_NAME_BANK, *vocabulary),
    )
    return TextCorrectionOut(text=corrected)


@router.get("/ocr-vocabulary", response_model=list[str])
async def ocr_vocabulary(session: AsyncSession = Depends(get_session)):
    return list(
        await session.scalars(
            select(OcrVocabularyTerm.term).order_by(OcrVocabularyTerm.normalized_term)
        )
    )


@router.get("/media/{media_id}")
async def business_media(media_id: uuid.UUID):
    media_path = get_business_media_path(media_id)
    if not media_path.is_file():
        raise HTTPException(status_code=404, detail="Không tìm thấy ảnh.")
    return FileResponse(
        media_path,
        media_type="image/webp",
        headers={
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )


async def _validate_proposal_taxonomy(
    session: AsyncSession,
    category_id: uuid.UUID,
    area_id: uuid.UUID,
    category_ids: Optional[list[uuid.UUID]] = None,
) -> None:
    selected_ids = category_ids or [category_id]
    if (
        not selected_ids
        or len(set(selected_ids)) != len(selected_ids)
        or selected_ids[0] != category_id
    ):
        raise HTTPException(
            status_code=422,
            detail="Hãy chọn danh mục chính đầu tiên và không chọn trùng danh mục.",
        )
    categories = await session.scalars(
        select(Category.id).where(
            Category.id.in_(selected_ids),
            Category.is_active.is_(True),
            Category.coming_soon.is_(False),
        )
    )
    area = await session.scalar(select(Area.id).where(Area.id == area_id))
    if len(set(categories)) != len(selected_ids):
        raise HTTPException(status_code=422, detail="Danh mục không tồn tại hoặc chưa mở.")
    if area is None:
        raise HTTPException(status_code=422, detail="Khu vực không tồn tại.")


@router.post(
    "/business-suggestions",
    response_model=BusinessSuggestionCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
async def suggest_business(
    request: Request,
    session: AsyncSession = Depends(get_session),
):
    payload, image_uploads = await _proposal_request_data(request, BusinessProposalCreateIn)
    await _validate_proposal_taxonomy(
        session, payload.category_id, payload.area_id, payload.category_ids
    )
    stored_images = await _store_proposal_images_async(image_uploads)
    excluded_fields = {"submitter_name", "submitter_contact", "note"}
    if "price_level" not in payload.model_fields_set:
        excluded_fields.add("price_level")
    data = payload.model_dump(mode="json", exclude=excluded_fields)
    if stored_images:
        data["images"] = [
            {key: value for key, value in image.items() if key != "id"}
            for image in stored_images
        ]
        data["_uploaded_media_ids"] = [str(image["id"]) for image in stored_images]
    suggestion = BusinessSuggestion(
        kind="new_business",
        payload=data,
        submitter_name=payload.submitter_name,
        submitter_contact=payload.submitter_contact,
        note=payload.note,
    )
    session.add(suggestion)
    try:
        await session.commit()
    except SQLAlchemyError as error:
        await session.rollback()
        await run_in_threadpool(
            delete_business_media, [str(image["id"]) for image in stored_images]
        )
        if isinstance(error, IntegrityError):
            raise HTTPException(status_code=409, detail="Không thể lưu đề xuất.") from error
        raise
    await session.refresh(suggestion)
    return {"id": suggestion.id, "status": suggestion.status}


@router.post(
    "/businesses/{slug}/suggestions",
    response_model=BusinessSuggestionCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
async def suggest_business_edit(
    slug: str,
    request: Request,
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
    payload, image_uploads = await _proposal_request_data(request, BusinessEditProposalIn)
    changes = payload.model_dump(
        mode="json",
        exclude_unset=True,
        exclude={"submitter_name", "submitter_contact", "note"},
    )
    category_ids = changes.get("category_ids")
    category_id = changes.get(
        "category_id",
        category_ids[0] if category_ids else business.category_id,
    )
    area_id = changes.get("area_id", business.area_id)
    if category_id is None or area_id is None:
        raise HTTPException(status_code=422, detail="Danh mục và khu vực không được để trống.")
    parsed_category_ids = (
        [uuid.UUID(str(value)) for value in category_ids] if category_ids else None
    )
    await _validate_proposal_taxonomy(
        session,
        uuid.UUID(str(category_id)),
        uuid.UUID(str(area_id)),
        parsed_category_ids,
    )
    if "delivery_available" in changes and changes["delivery_available"] is not True:
        changes["delivery_info"] = None
    stored_images = await _store_proposal_images_async(image_uploads)
    if stored_images:
        changes["images"] = [
            {key: value for key, value in image.items() if key != "id"}
            for image in stored_images
        ]
        changes["_uploaded_media_ids"] = [str(image["id"]) for image in stored_images]
    suggestion = BusinessSuggestion(
        kind="edit_business",
        business_id=business.id,
        payload=changes,
        submitter_name=payload.submitter_name,
        submitter_contact=payload.submitter_contact,
        note=payload.note,
    )
    session.add(suggestion)
    try:
        await session.commit()
    except SQLAlchemyError as error:
        await session.rollback()
        await run_in_threadpool(
            delete_business_media, [str(image["id"]) for image in stored_images]
        )
        if isinstance(error, IntegrityError):
            raise HTTPException(status_code=409, detail="Không thể lưu đề xuất.") from error
        raise
    await session.refresh(suggestion)
    return {"id": suggestion.id, "status": suggestion.status}


@router.post(
    "/businesses/{slug}/closed-suggestions",
    response_model=BusinessSuggestionCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
async def suggest_business_closed(
    slug: str,
    payload: BusinessClosedReportIn,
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
    suggestion = BusinessSuggestion(
        kind="closed_business",
        business_id=business.id,
        payload={},
        submitter_name=payload.submitter_name,
        submitter_contact=payload.submitter_contact,
        note=payload.note,
    )
    session.add(suggestion)
    await session.commit()
    await session.refresh(suggestion)
    return {"id": suggestion.id, "status": suggestion.status}


@router.post(
    "/businesses/{slug}/quality-complaints",
    response_model=BusinessSuggestionCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
async def submit_business_quality_complaint(
    slug: str,
    request: Request,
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
    payload, image_uploads = await _proposal_request_data(
        request,
        BusinessQualityComplaintIn,
        max_images=MAX_QUALITY_COMPLAINT_IMAGES,
    )
    stored_images = await _store_proposal_images_async(image_uploads)
    suggestion = BusinessSuggestion(
        kind="quality_complaint",
        business_id=business.id,
        payload={
            "images": [
                {key: value for key, value in image.items() if key != "id"}
                for image in stored_images
            ],
            "_uploaded_media_ids": [str(image["id"]) for image in stored_images],
        },
        note=payload.note,
    )
    session.add(suggestion)
    try:
        await session.commit()
    except SQLAlchemyError as error:
        await session.rollback()
        await run_in_threadpool(
            delete_business_media, [str(image["id"]) for image in stored_images]
        )
        if isinstance(error, IntegrityError):
            raise HTTPException(status_code=409, detail="Không thể lưu khiếu nại.") from error
        raise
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
    menu_q: Optional[str] = Query(None, max_length=160),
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
        menu_q=menu_q,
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
