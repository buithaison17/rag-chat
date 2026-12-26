"""Entrypoint FastAPI cho Backend API Gateway."""
import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from .api.routers import admin, auth, chat, documents, feedbacks
from .core.config import settings
from .core.database import AsyncSessionLocal, get_db
from .core.security import RateLimitMiddleware, SecurityHeadersMiddleware, hash_password
from .models.user import User
from .services.ai_client import AIClient, AIServiceError, get_ai_client

log = logging.getLogger("backend")


async def seed_default_admin() -> None:
    """Tạo tài khoản admin mặc định nếu chưa có trong DB."""
    async with AsyncSessionLocal() as db:
        res = await db.execute(select(User).where(User.username == settings.ADMIN_USERNAME))
        if res.scalar_one_or_none() is None:
            admin_user = User(
                email=settings.ADMIN_EMAIL,
                username=settings.ADMIN_USERNAME,
                hashed_password=hash_password(settings.ADMIN_PASSWORD),
                role="admin",
            )
            db.add(admin_user)
            await db.commit()
            log.info("Đã tạo tài khoản admin mặc định: %s", settings.ADMIN_USERNAME)


@asynccontextmanager
async def lifespan(_: FastAPI):
    try:
        await seed_default_admin()
    except Exception as exc:
        log.warning("Bỏ qua seed admin khi khởi động (có thể chưa migrate DB): %s", exc)
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RateLimitMiddleware)


@app.exception_handler(Exception)
async def safe_unexpected_error(_: Request, exc: Exception):
    log.exception("Lỗi hệ thống không xác định", exc_info=exc)
    return JSONResponse({"detail": "Lỗi hệ thống nội bộ"}, status_code=500)

app.include_router(auth.router)
app.include_router(documents.router)
app.include_router(chat.router)
app.include_router(feedbacks.router)
app.include_router(admin.router)


@app.get("/health", tags=["Health"])
async def health(
    db: AsyncSession = Depends(get_db),
    ai: AIClient = Depends(get_ai_client),
):
    """Kiểm tra trạng thái Backend, PostgreSQL và AI Service."""
    db_status = "ok"
    try:
        await db.execute(text("SELECT 1"))
    except Exception as exc:
        db_status = f"error: {exc}"

    ai_status = "ok"
    try:
        await ai.health()
    except AIServiceError as exc:
        ai_status = f"error: {exc.detail}"

    overall = "ok" if db_status == "ok" and ai_status == "ok" else "degraded"
    return {"status": overall, "database": db_status, "ai_service": ai_status}
