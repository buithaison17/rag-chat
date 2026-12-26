"""Cấu hình đọc từ biến môi trường / file .env ở thư mục gốc."""
import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(os.getenv("PROJECT_ROOT") or Path(__file__).resolve().parents[2])
load_dotenv(ROOT / ".env")


def env(name: str, default: str = "") -> str:
    value = os.getenv(name, "").strip()
    return default if not value or value.startswith("your_") else value


def path(name: str, default: str) -> Path:
    p = Path(env(name, default))
    return p if p.is_absolute() else ROOT / p


RAW_DIR = path("RAW_DATA_DIR", "data/raw")
DOCS_DIR = path("DOCS_DATA_DIR", "data/docs")
PROCESSED_DIR = path("PROCESSED_DATA_DIR", "data/processed")
MODEL_DIR = path("MODEL_DIR", "models")
SENTIMENT_MODEL = env("SENTIMENT_MODEL", "phobert")
CHROMA_DIR = path("CHROMA_PERSIST_DIR", "chroma_db")
FAISS_DIR = path("FAISS_INDEX_DIR", "faiss_index")

DEFAULT_EMBEDDING = env("DEFAULT_EMBEDDING_MODEL", "gemini")
DEFAULT_LLM = env("DEFAULT_LLM_MODEL", "gemini")
DEFAULT_STORE = env("DEFAULT_VECTOR_STORE", "chroma")
CHUNK_SIZE = int(env("CHUNK_SIZE", "700"))
CHUNK_OVERLAP = int(env("CHUNK_OVERLAP", "100"))
TOP_K = int(env("TOP_K", "6"))
MAX_UPLOAD_MB = int(env("MAX_UPLOAD_MB", "20"))
CORS_ORIGINS = env("CORS_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",")

GEMINI_MODEL = env("GEMINI_MODEL", "gemini-3.5-flash-lite")
GEMINI_EMBEDDING_MODEL = env("GEMINI_EMBEDDING_MODEL", "models/gemini-embedding-001")
OLLAMA_URL = env("OLLAMA_BASE_URL", "http://localhost:11434")
LLAMA_MODEL = env("OLLAMA_LLAMA_MODEL", "llama3")
MISTRAL_MODEL = env("OLLAMA_MISTRAL_MODEL", "mistral")


class ServiceError(Exception):
    """Lỗi nghiệp vụ kèm mã HTTP."""

    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status
