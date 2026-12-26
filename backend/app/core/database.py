"""Kết nối bất đồng bộ tới PostgreSQL qua SQLAlchemy 2.0."""
from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from .config import settings

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=False,
    pool_pre_ping=True,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


class Base(DeclarativeBase):
    """Base class cho tất cả ORM models."""
    pass


def get_session_factory():
    """Trả về session factory (dùng cho background tasks và dễ override khi test)."""
    return AsyncSessionLocal


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Dependency cung cấp AsyncSession cho mỗi request."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()
