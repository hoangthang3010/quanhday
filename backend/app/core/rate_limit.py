import hashlib
import math
import secrets
import time
from collections import defaultdict, deque
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from ipaddress import ip_address

from sqlalchemy import case, select
from sqlalchemy.dialects.postgresql import insert
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.types import ASGIApp

from app.db.session import SessionLocal
from app.models import PublicDeviceAbuse

PUBLIC_DATA_RATE_LIMIT = 60
PUBLIC_DATA_RATE_WINDOW_SECONDS = 60
MAP_VIEWPORT_RATE_LIMIT = 600
PUBLIC_DEVICE_COOKIE = "quanhday_device"
PUBLIC_DEVICE_COOKIE_MAX_AGE = 365 * 24 * 60 * 60
PUBLIC_DEVICE_VIOLATION_LIMIT = 3
PUBLIC_DEVICE_VIOLATION_WINDOW_SECONDS = 24 * 60 * 60
PUBLIC_DEVICE_VIOLATION_COOLDOWN_SECONDS = 5 * 60


class PublicDataRateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(
        self,
        app: ASGIApp,
        *,
        api_prefix: str,
        max_requests: int = PUBLIC_DATA_RATE_LIMIT,
        window_seconds: int = PUBLIC_DATA_RATE_WINDOW_SECONDS,
        clock: Callable[[], float] = time.monotonic,
    ):
        super().__init__(app)
        self.api_prefix = api_prefix.rstrip("/")
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.clock = clock
        self.requests: dict[str, deque[float]] = defaultdict(deque)
        self.map_viewport_requests: dict[str, deque[float]] = defaultdict(deque)
        self.last_cleanup = 0.0

    def _is_public_data_request(self, request: Request) -> bool:
        if request.method != "GET":
            return False
        businesses_path = f"{self.api_prefix}/businesses"
        return request.url.path == businesses_path or request.url.path.startswith(
            f"{businesses_path}/"
        )

    def _is_map_viewport_request(self, request: Request) -> bool:
        return (
            request.method == "GET"
            and request.url.path == f"{self.api_prefix}/businesses"
            and {"west", "south", "east", "north"}.issubset(request.query_params.keys())
        )

    @staticmethod
    def _client_ip(request: Request) -> str:
        forwarded_ip = request.headers.get("cf-connecting-ip")
        if forwarded_ip:
            try:
                return str(ip_address(forwarded_ip.strip()))
            except ValueError:
                pass
        return request.client.host if request.client else "unknown"

    @staticmethod
    def _device_id(request: Request) -> tuple[str, bool]:
        value = request.cookies.get(PUBLIC_DEVICE_COOKIE, "")
        if (
            len(value) == 43
            and value.isascii()
            and all(character.isalnum() or character in "-_" for character in value)
        ):
            return value, False
        return secrets.token_urlsafe(32), True

    @staticmethod
    def _device_hash(device_id: str) -> str:
        return hashlib.sha256(device_id.encode("ascii")).hexdigest()

    @staticmethod
    async def _is_device_blacklisted(device_hash: str) -> bool:
        async with SessionLocal() as session:
            blocked_at = await session.scalar(
                select(PublicDeviceAbuse.blocked_at).where(
                    PublicDeviceAbuse.device_hash == device_hash
                )
            )
        return blocked_at is not None

    @staticmethod
    async def _record_device_violation(device_hash: str) -> bool:
        now = datetime.now(timezone.utc)
        cutoff = now - timedelta(seconds=PUBLIC_DEVICE_VIOLATION_WINDOW_SECONDS)
        cooldown_cutoff = now - timedelta(seconds=PUBLIC_DEVICE_VIOLATION_COOLDOWN_SECONDS)
        expired_window = PublicDeviceAbuse.window_started_at <= cutoff
        new_violation = PublicDeviceAbuse.last_violation_at <= cooldown_cutoff
        next_violations = case(
            (expired_window, 1),
            (new_violation, PublicDeviceAbuse.violations + 1),
            else_=PublicDeviceAbuse.violations,
        )
        next_blocked_at = case(
            (PublicDeviceAbuse.blocked_at.is_not(None), PublicDeviceAbuse.blocked_at),
            (next_violations >= PUBLIC_DEVICE_VIOLATION_LIMIT, now),
            else_=None,
        )
        statement = (
            insert(PublicDeviceAbuse)
            .values(
                device_hash=device_hash,
                violations=1,
                window_started_at=now,
                last_violation_at=now,
            )
            .on_conflict_do_update(
                index_elements=[PublicDeviceAbuse.device_hash],
                set_={
                    "violations": next_violations,
                    "window_started_at": case(
                        (expired_window, now),
                        else_=PublicDeviceAbuse.window_started_at,
                    ),
                    "last_violation_at": case(
                        (expired_window, now),
                        (new_violation, now),
                        else_=PublicDeviceAbuse.last_violation_at,
                    ),
                    "blocked_at": next_blocked_at,
                },
            )
            .returning(PublicDeviceAbuse.blocked_at)
        )
        async with SessionLocal.begin() as session:
            blocked_at = (await session.execute(statement)).scalar_one()
        return blocked_at is not None

    @staticmethod
    def _set_device_cookie(response: Response, request: Request, device_id: str) -> None:
        response.set_cookie(
            PUBLIC_DEVICE_COOKIE,
            device_id,
            max_age=PUBLIC_DEVICE_COOKIE_MAX_AGE,
            httponly=True,
            secure=request.url.scheme == "https",
            samesite="lax",
            path="/",
        )

    def _allow_request(
        self,
        client_ip: str,
        now: float,
        *,
        map_viewport: bool = False,
    ) -> tuple[bool, int]:
        request_store = self.map_viewport_requests if map_viewport else self.requests
        request_limit = MAP_VIEWPORT_RATE_LIMIT if map_viewport else self.max_requests
        if now - self.last_cleanup >= self.window_seconds:
            cutoff = now - self.window_seconds
            for store in (self.requests, self.map_viewport_requests):
                for ip, timestamps in list(store.items()):
                    while timestamps and timestamps[0] <= cutoff:
                        timestamps.popleft()
                    if not timestamps:
                        del store[ip]
            self.last_cleanup = now

        timestamps = request_store[client_ip]
        cutoff = now - self.window_seconds
        while timestamps and timestamps[0] <= cutoff:
            timestamps.popleft()

        if len(timestamps) >= request_limit:
            retry_after = max(1, math.ceil(timestamps[0] + self.window_seconds - now))
            return False, retry_after

        timestamps.append(now)
        return True, 0

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint,
    ) -> Response:
        if not self._is_public_data_request(request):
            return await call_next(request)

        device_id, needs_cookie = self._device_id(request)
        device_hash = self._device_hash(device_id)
        if not needs_cookie and await self._is_device_blacklisted(device_hash):
            response = JSONResponse(
                status_code=403,
                content={
                    "detail": "Trình duyệt này đã bị chặn do vượt giới hạn truy cập nhiều lần."
                },
            )
            return response

        map_viewport = self._is_map_viewport_request(request)
        allowed, retry_after = self._allow_request(
            self._client_ip(request), self.clock(), map_viewport=map_viewport
        )
        if not allowed:
            blacklisted = (
                False
                if map_viewport
                else await self._record_device_violation(device_hash)
            )
            response = JSONResponse(
                status_code=403 if blacklisted else 429,
                content={
                    "detail": (
                        "Trình duyệt này đã bị chặn do vượt giới hạn truy cập nhiều lần."
                        if blacklisted
                        else "Bạn gửi yêu cầu quá nhanh. Vui lòng thử lại sau."
                    )
                },
                headers={} if blacklisted else {"Retry-After": str(retry_after)},
            )
            if needs_cookie:
                self._set_device_cookie(response, request, device_id)
            return response

        response = await call_next(request)
        if needs_cookie:
            self._set_device_cookie(response, request, device_id)
        return response
