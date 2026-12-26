"""Pydantic schemas cho Document & Ingest."""
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    filename: str
    folder: str
    size_bytes: int
    uploaded_by: UUID | None
    created_at: datetime


class IngestRequest(BaseModel):
    embedding: str = "gemini"
    store: str = "chroma"
    background: bool = False


class IngestRunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    embedding: str
    store: str
    status: str
    chunks_count: int | None
    files_count: int | None
    errors: list
    triggered_by: UUID | None
    created_at: datetime
