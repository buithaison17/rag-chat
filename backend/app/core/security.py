"""Xử lý mật khẩu, JWT token, RBAC, Rate Limiting, Security Headers và Upload Hardening."""
import re
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.responses import JSONResponse
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.middleware.base import BaseHTTPMiddleware

from .config import settings
from .database import get_db

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")
SUPPORTED_UPLOAD_EXTENSIONS = {".pdf", ".docx", ".txt", ".md"}


def hash_password(password: str) -> str:
    """Băm mật khẩu bằng bcrypt."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Kiểm tra mật khẩu thô với mật khẩu đã băm."""
    return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))


def create_access_token(user_id: UUID, role: str) -> str:
    """Tạo JWT access token chứa sub (user_id) và role."""
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": str(user_id),
        "role": role,
        "exp": expire,
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> dict:
    """Giải mã và xác thực JWT access token."""
    try:
        return jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token đã hết hạn",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token không hợp lệ",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
):
    """Lấy thông tin user hiện tại từ JWT token."""
    from ..models.user import User

    payload = decode_access_token(token)
    user_id_str = payload.get("sub")
    if not user_id_str:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token thiếu thông tin người dùng")
    try:
        user_id = UUID(user_id_str)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Định dạng user_id không hợp lệ") from exc

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Tài khoản không tồn tại hoặc đã bị khóa")
    return user


async def require_admin(current_user=Depends(get_current_user)):
    """Chỉ cho phép người dùng có vai trò admin."""
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền thực hiện thao tác này (yêu cầu admin)",
        )
    return current_user


def sanitize_upload_filename(raw_name: str | None) -> str:
    """Chống path traversal và kiểm tra phần mở rộng tài liệu hợp lệ."""
    base = Path((raw_name or "").replace("\\", "/")).name.strip()
    base = re.sub(r"[^\w.\- ]+", "_", base)
    if not base or base in (".", ".."):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tên file không hợp lệ")
    ext = Path(base).suffix.lower()
    if ext not in SUPPORTED_UPLOAD_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Chỉ hỗ trợ định dạng: {sorted(SUPPORTED_UPLOAD_EXTENSIONS)}",
        )
    return base


def validate_upload_size(content: bytes) -> None:
    """Kiểm tra dung lượng file không vượt quá MAX_UPLOAD_MB."""
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File vượt quá giới hạn {settings.MAX_UPLOAD_MB} MB",
        )


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Tự động gắn các HTTP security headers chuẩn OWASP."""

    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Giới hạn tần suất request theo IP (sliding window 60 giây)."""

    def __init__(self, app):
        super().__init__(app)
        self._hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        self._hits.clear()

    async def dispatch(self, request: Request, call_next):
        if not settings.RATE_LIMIT_ENABLED or request.url.path == "/health":
            return await call_next(request)

        forwarded = request.headers.get("x-forwarded-for")
        client_ip = forwarded.split(",")[0].strip() if forwarded else (
            request.client.host if request.client else "unknown"
        )
        is_chat = request.method == "POST" and (
            request.url.path.endswith("/chat") or request.url.path.endswith("/chat/stream")
        )
        bucket = "chat" if is_chat else "default"
        limit = settings.RATE_LIMIT_CHAT_PER_MINUTE if is_chat else settings.RATE_LIMIT_DEFAULT_PER_MINUTE

        now = time.monotonic()
        window_start = now - 60.0
        q = self._hits[(client_ip, bucket)]
        while q and q[0] < window_start:
            q.popleft()

        if len(q) >= limit:
            retry_after = max(1, int(60 - (now - q[0])))
            return JSONResponse(
                {"detail": "Quá nhiều yêu cầu, vui lòng thử lại sau."},
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                headers={"Retry-After": str(retry_after)},
            )

        q.append(now)
        return await call_next(request)
