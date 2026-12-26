"""Cấu hình Backend API đọc từ biến môi trường / file .env ở thư mục gốc."""
from pathlib import Path
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    PROJECT_NAME: str = "RAG Document QA - Backend API"
    VERSION: str = "1.0.0"

    # PostgreSQL
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/rag_chat"

    # JWT Security
    JWT_SECRET_KEY: str = "change-me-in-production-super-secret-key"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24h

    # AI Service
    AI_SERVICE_URL: str = "http://localhost:8000"
    AI_REQUEST_TIMEOUT: float = 180.0
    AI_INGEST_TIMEOUT: float = 600.0
    CHAT_HISTORY_LIMIT: int = 10
    CHAT_HISTORY_MAX_CHARS: int = 2000

    # Security & Rate Limit
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_CHAT_PER_MINUTE: int = 30
    RATE_LIMIT_DEFAULT_PER_MINUTE: int = 120
    MAX_UPLOAD_MB: int = 20

    # CORS
    CORS_ORIGINS: Annotated[list[str], NoDecode] = ["http://localhost:3000", "http://localhost:5173"]

    # Default Admin Seed (optional, for dev)
    ADMIN_EMAIL: str = "admin@ragchat.dev"
    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: str = "admin123"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors(cls, v):
        if isinstance(v, str):
            return [item.strip() for item in v.split(",") if item.strip()]
        return v


settings = Settings()
