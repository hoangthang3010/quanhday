import uuid
from datetime import datetime, timezone

import jwt
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import (
    create_token_pair,
    decode_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.db.session import get_session
from app.models import RefreshToken, User
from app.schemas.auth import AdminCredentialsIn, CredentialsIn, RefreshIn, TokenPairOut, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenPairOut, status_code=status.HTTP_201_CREATED)
async def register(payload: CredentialsIn, session: AsyncSession = Depends(get_session)):
    user = User(email=payload.email, password_hash=hash_password(payload.password), role="owner")
    session.add(user)
    try:
        await session.flush()
        token_pair = await create_token_pair(session, user)
    except IntegrityError:
        await session.rollback()
        raise HTTPException(status_code=409, detail="Email này đã được đăng ký.") from None
    return token_pair


@router.post("/login", response_model=TokenPairOut)
async def login(payload: CredentialsIn, session: AsyncSession = Depends(get_session)):
    user = await session.scalar(select(User).where(User.email == payload.email))
    if (
        user is None
        or user.role != "owner"
        or not user.is_active
        or not verify_password(payload.password, user.password_hash)
    ):
        raise HTTPException(status_code=401, detail="Email hoặc mật khẩu không chính xác.")
    return await create_token_pair(session, user)


@router.post("/admin/login", response_model=TokenPairOut)
async def admin_login(
    payload: AdminCredentialsIn, session: AsyncSession = Depends(get_session)
):
    if "@" in payload.identifier:
        user = await session.scalar(
            select(User).where(User.email == payload.identifier, User.role == "admin")
        )
    else:
        admins = await session.scalars(select(User).where(User.role == "admin"))
        matches = [
            admin for admin in admins
            if admin.email.partition("@")[0] == payload.identifier
        ]
        user = matches[0] if len(matches) == 1 else None
    if (
        user is None
        or not user.is_active
        or not verify_password(payload.password, user.password_hash)
    ):
        raise HTTPException(status_code=401, detail="Email hoặc mật khẩu quản trị không chính xác.")
    return await create_token_pair(session, user)


@router.post("/refresh", response_model=TokenPairOut)
async def refresh(payload: RefreshIn, session: AsyncSession = Depends(get_session)):
    try:
        claims = decode_token(payload.refresh_token, "refresh")
        user_id = uuid.UUID(claims["sub"])
        token_id = uuid.UUID(claims["jti"])
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise HTTPException(status_code=401, detail="Refresh token không hợp lệ hoặc đã hết hạn.") from None

    token = await session.scalar(
        select(RefreshToken).where(
            RefreshToken.jti == str(token_id),
            RefreshToken.user_id == user_id,
            RefreshToken.revoked_at.is_(None),
            RefreshToken.expires_at > datetime.now(timezone.utc),
        )
    )
    user = await session.scalar(select(User).where(User.id == user_id, User.is_active.is_(True)))
    if token is None or user is None:
        raise HTTPException(status_code=401, detail="Refresh token không hợp lệ hoặc đã hết hạn.")
    token.revoked_at = datetime.now(timezone.utc)
    return await create_token_pair(session, user)


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)):
    return user
