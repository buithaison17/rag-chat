"""Fixtures dùng chung cho kiểm thử Backend."""
import os
from collections.abc import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.core.database import Base, get_db, get_session_factory
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models.user import User
from app.services.ai_client import AIServiceError, get_ai_client

TEST_DB_URL = os.getenv("TEST_DATABASE_URL", "sqlite+aiosqlite:///./test_backend.db")


class FakeAIClient:
    """Mock AIClient để test toàn bộ luồng Backend không cần LLM/GPU."""

    def __init__(self):
        self.fail_feedback = False
        self.fail_ingest = False
        self.chat_calls: list[dict] = []
        self.remote_docs = [
            {"name": "architecture_4_layers.md", "size": 1024, "folder": "docs"},
        ]

    async def health(self) -> dict:
        return {"status": "ok"}

    async def get_models(self) -> dict:
        return {
            "embeddings": ["bge-m3", "ada-002", "phobert"],
            "llms": ["gemini", "llama3", "mistral"],
            "stores": ["chroma", "faiss"],
            "defaults": {"embedding": "bge-m3", "llm": "gemini", "store": "chroma"},
        }

    async def list_documents(self) -> list[dict]:
        return list(self.remote_docs)

    async def upload_document(self, filename: str, content: bytes, content_type: str | None) -> dict:
        item = {"name": filename, "size": len(content), "folder": "raw"}
        self.remote_docs = [d for d in self.remote_docs if d["name"] != filename] + [item]
        return {"name": filename, "size": len(content)}

    async def delete_document(self, filename: str) -> dict:
        self.remote_docs = [d for d in self.remote_docs if d["name"] != filename]
        return {"deleted": filename}

    async def ingest(self, embedding: str, store: str) -> dict:
        if self.fail_ingest:
            raise AIServiceError(409, "Không có tài liệu nào đọc được")
        return {"embedding": embedding, "store": store, "chunks": 12, "files": 2, "errors": []}

    async def chat(
        self,
        *,
        question: str,
        embedding: str,
        llm: str,
        store: str,
        top_k: int,
        hybrid: bool,
        use_agent: bool = False,
        history: list[dict] | None = None,
    ) -> dict:
        self.chat_calls.append({"question": question, "use_agent": use_agent, "history": list(history or [])})
        resp = {
            "answer": f"Trả lời mẫu cho: {question} [1]",
            "sources": [
                {
                    "index": 1,
                    "source": "architecture_4_layers.md",
                    "page": 1,
                    "content": "Kiến trúc gồm 4 tầng: Presentation, Application, Storage, Infrastructure.",
                }
            ],
            "embedding": embedding,
            "llm": llm,
            "store": store,
            "latency_ms": 125,
        }
        if use_agent:
            resp["steps"] = [{"tool": "search_documents", "input": question}]
        return resp

    async def chat_stream(
        self,
        *,
        question: str,
        embedding: str,
        llm: str,
        store: str,
        top_k: int,
        hybrid: bool,
        history: list[dict] | None = None,
    ):
        self.chat_calls.append({"question": question, "use_agent": False, "history": list(history or [])})
        sources = [
            {
                "index": 1,
                "source": "architecture_4_layers.md",
                "page": 1,
                "content": "Kiến trúc gồm 4 tầng: Presentation, Application, Storage, Infrastructure.",
            }
        ]
        yield {"type": "sources", "sources": sources, "embedding": embedding, "llm": llm, "store": store}
        yield {"type": "token", "content": "Trả lời "}
        yield {"type": "token", "content": f"stream cho: {question} [1]"}
        yield {
            "type": "done",
            "answer": f"Trả lời stream cho: {question} [1]",
            "sources": sources,
            "latency_ms": 95,
        }

    async def classify(self, texts: list[str], model: str = "phobert") -> list[dict]:
        return [{"text": t, "label": "tích cực", "confidence": 0.95} for t in texts]

    async def feedback(self, *, question: str, answer: str, rating: str, note: str) -> dict:
        if self.fail_feedback:
            raise AIServiceError(502, "AI service unavailable")
        return {"saved": True, "sentiment": "positive" if rating == "like" else "negative"}

    async def evaluate(self, payload: dict) -> dict:
        return {
            "faithfulness": 0.92,
            "answer_relevancy": 0.88,
            "context_precision": 0.85,
            "samples": len(payload.get("samples", [])),
        }


@pytest_asyncio.fixture
async def db_env() -> AsyncGenerator[tuple[AsyncSession, async_sessionmaker], None]:
    engine = create_async_engine(TEST_DB_URL, echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as session:
        yield session, session_factory

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()
    if TEST_DB_URL.startswith("sqlite") and os.path.exists("test_backend.db"):
        os.remove("test_backend.db")


@pytest_asyncio.fixture
async def db_session(db_env) -> AsyncSession:
    return db_env[0]


@pytest.fixture
def fake_ai() -> FakeAIClient:
    return FakeAIClient()


@pytest_asyncio.fixture
async def client(db_env, fake_ai: FakeAIClient) -> AsyncGenerator[AsyncClient, None]:
    db_session, session_factory = db_env
    orig_rl = settings.RATE_LIMIT_ENABLED
    settings.RATE_LIMIT_ENABLED = False

    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_session_factory] = lambda: session_factory
    app.dependency_overrides[get_ai_client] = lambda: fake_ai

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac

    app.dependency_overrides.clear()
    settings.RATE_LIMIT_ENABLED = orig_rl


@pytest_asyncio.fixture
async def admin_headers(db_session: AsyncSession) -> dict[str, str]:
    admin = User(
        email="admin@test.local",
        username="admin_test",
        hashed_password=hash_password("admin123"),
        role="admin",
    )
    db_session.add(admin)
    await db_session.commit()
    await db_session.refresh(admin)
    token = create_access_token(admin.id, admin.role)
    return {"Authorization": f"Bearer {token}"}


@pytest_asyncio.fixture
async def user_headers(db_session: AsyncSession) -> dict[str, str]:
    user = User(
        email="user@test.local",
        username="user_test",
        hashed_password=hash_password("user123"),
        role="user",
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    token = create_access_token(user.id, user.role)
    return {"Authorization": f"Bearer {token}"}
