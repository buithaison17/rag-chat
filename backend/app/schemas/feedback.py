"""Pydantic schemas cho Feedback, Evaluation & Admin Stats."""
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class FeedbackCreate(BaseModel):
    rating: Literal["like", "dislike"]
    note: str = Field(default="", max_length=2000)


class FeedbackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    message_id: UUID
    user_id: UUID
    rating: str
    note: str
    sentiment: str | None
    created_at: datetime


class EvaluateSample(BaseModel):
    question: str = Field(min_length=1)
    ground_truth: str = Field(min_length=1)


class ClassifyRequest(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=64)
    model: str = "phobert"


class EvaluateRequest(BaseModel):
    embedding: str = "gemini"
    llm: str = "gemini"
    store: str = "chroma"
    judge: str = "gemini"
    samples: list[EvaluateSample] = Field(min_length=1, max_length=50)


class EvaluationRunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    embedding: str
    llm: str
    store: str
    judge: str
    metrics: dict
    triggered_by: UUID | None
    created_at: datetime


class ModelStatsItem(BaseModel):
    llm: str
    total_messages: int
    avg_latency_ms: float | None
    likes: int
    dislikes: int


class AdminStatsOut(BaseModel):
    total_users: int
    total_documents: int
    total_conversations: int
    total_messages: int
    total_feedbacks: int
    like_count: int
    dislike_count: int
    avg_latency_ms: float | None
    sentiment_distribution: dict[str, int]
    by_llm: list[ModelStatsItem]
