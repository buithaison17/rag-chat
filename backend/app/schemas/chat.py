"""Pydantic schemas cho Conversation & Chat."""
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ConversationCreate(BaseModel):
    title: str = Field(default="Cuộc trò chuyện mới", min_length=1, max_length=255)
    default_llm: str = "gemini"
    default_embedding: str = "gemini"
    default_store: str = "chroma"


class ConversationUpdate(BaseModel):
    title: str = Field(min_length=1, max_length=255)


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    title: str
    default_llm: str
    default_embedding: str
    default_store: str
    created_at: datetime
    updated_at: datetime


class MessageSourceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    source_index: int
    document_name: str
    page: int | None
    content: str


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    conversation_id: UUID
    role: str
    content: str
    llm: str | None
    embedding: str | None
    store: str | None
    hybrid: bool
    use_agent: bool = False
    agent_steps: list[dict] = []
    latency_ms: int | None
    created_at: datetime
    sources: list[MessageSourceOut] = []


class ConversationDetailOut(ConversationOut):
    messages: list[MessageOut] = []


class ChatAskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000, pattern=r"\S")
    llm: str | None = None
    embedding: str | None = None
    store: str | None = None
    top_k: int = Field(default=6, ge=1, le=20)
    hybrid: bool = False
    use_agent: bool = False


class ChatAskResponse(BaseModel):
    user_message: MessageOut
    assistant_message: MessageOut
