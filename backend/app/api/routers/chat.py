"""Router hội thoại, hỏi đáp RAG có nhớ ngữ cảnh và danh sách mô hình."""
import json
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ...core.config import settings
from ...core.database import get_db, get_session_factory
from ...core.security import get_current_user
from ...models.chat import Conversation, Message, MessageSource
from ...models.user import User
from ...schemas.chat import (
    ChatAskRequest,
    ChatAskResponse,
    ConversationCreate,
    ConversationDetailOut,
    ConversationOut,
    ConversationUpdate,
    MessageOut,
)
from ...services.ai_client import AIClient, AIServiceError, get_ai_client

router = APIRouter(prefix="/api", tags=["Chat & Conversations"])


async def _get_owned_conversation(
    conversation_id: UUID, user_id: UUID, db: AsyncSession, *, with_messages: bool = False
) -> Conversation:
    stmt = select(Conversation).where(Conversation.id == conversation_id, Conversation.user_id == user_id)
    if with_messages:
        stmt = stmt.options(selectinload(Conversation.messages).selectinload(Message.sources))
    res = await db.execute(stmt)
    conv = res.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy cuộc trò chuyện")
    return conv


@router.get("/models")
async def get_models(
    _: User = Depends(get_current_user),
    ai: AIClient = Depends(get_ai_client),
):
    """Lấy danh sách LLM, Embedding, Vector Store khả dụng từ ai-service."""
    return await ai.get_models()


@router.get("/conversations", response_model=list[ConversationOut])
async def list_conversations(
    q: str | None = None,
    limit: int = 50,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Danh sách các cuộc trò chuyện của người dùng hiện tại (hỗ trợ tìm kiếm & phân trang)."""
    stmt = select(Conversation).where(Conversation.user_id == current_user.id)
    if q and q.strip():
        stmt = stmt.where(Conversation.title.ilike(f"%{q.strip()}%"))
    stmt = stmt.order_by(Conversation.updated_at.desc()).offset(max(offset, 0)).limit(min(max(limit, 1), 100))
    res = await db.execute(stmt)
    return res.scalars().all()


@router.post("/conversations", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
async def create_conversation(
    payload: ConversationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Tạo cuộc trò chuyện mới."""
    conv = Conversation(
        user_id=current_user.id,
        title=payload.title,
        default_llm=payload.default_llm,
        default_embedding=payload.default_embedding,
        default_store=payload.default_store,
    )
    db.add(conv)
    await db.commit()
    await db.refresh(conv)
    return conv


@router.get("/conversations/{conversation_id}", response_model=ConversationDetailOut)
async def get_conversation(
    conversation_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lấy chi tiết cuộc trò chuyện kèm toàn bộ tin nhắn, nguồn trích dẫn và agent_steps."""
    return await _get_owned_conversation(conversation_id, current_user.id, db, with_messages=True)


@router.patch("/conversations/{conversation_id}", response_model=ConversationOut)
async def update_conversation(
    conversation_id: UUID,
    payload: ConversationUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Đổi tên cuộc trò chuyện."""
    conv = await _get_owned_conversation(conversation_id, current_user.id, db)
    conv.title = payload.title
    conv.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(conv)
    return conv


@router.delete("/conversations/{conversation_id}")
async def delete_conversation(
    conversation_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Xóa cuộc trò chuyện."""
    conv = await _get_owned_conversation(conversation_id, current_user.id, db)
    await db.delete(conv)
    await db.commit()
    return {"deleted": str(conversation_id)}


@router.post("/conversations/{conversation_id}/chat", response_model=ChatAskResponse)
async def ask_in_conversation(
    conversation_id: UUID,
    payload: ChatAskRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai: AIClient = Depends(get_ai_client),
):
    """Gửi câu hỏi RAG/Agent kèm lịch sử hội thoại trước đó và lưu kết quả vào PostgreSQL."""
    conv = await _get_owned_conversation(conversation_id, current_user.id, db)

    # Lấy N tin nhắn gần nhất trước câu hỏi hiện tại để AI nhớ ngữ cảnh hội thoại
    history_limit = max(settings.CHAT_HISTORY_LIMIT, 0)
    history: list[dict] = []
    if history_limit > 0:
        hist_res = await db.execute(
            select(Message)
            .where(Message.conversation_id == conv.id)
            .order_by(Message.created_at.desc())
            .limit(history_limit)
        )
        prior_msgs = list(reversed(hist_res.scalars().all()))
        max_chars = settings.CHAT_HISTORY_MAX_CHARS
        history = [
            {"role": m.role, "content": m.content[:max_chars]}
            for m in prior_msgs
            if m.role in ("user", "assistant") and m.content.strip()
        ]

    llm = payload.llm or conv.default_llm
    embedding = payload.embedding or conv.default_embedding
    store = payload.store or conv.default_store

    user_msg = Message(
        conversation_id=conv.id,
        role="user",
        content=payload.question,
        llm=llm,
        embedding=embedding,
        store=store,
        hybrid=payload.hybrid,
        use_agent=payload.use_agent,
    )
    db.add(user_msg)
    if conv.title == "Cuộc trò chuyện mới":
        conv.title = payload.question.strip()[:60]
    await db.flush()

    ai_result = await ai.chat(
        question=payload.question,
        embedding=embedding,
        llm=llm,
        store=store,
        top_k=payload.top_k,
        hybrid=payload.hybrid,
        use_agent=payload.use_agent,
        history=history,
    )

    assistant_msg = Message(
        conversation_id=conv.id,
        role="assistant",
        content=ai_result["answer"],
        llm=ai_result.get("llm", llm),
        embedding=ai_result.get("embedding", embedding),
        store=ai_result.get("store", store),
        hybrid=payload.hybrid,
        use_agent=payload.use_agent,
        agent_steps=ai_result.get("steps", []),
        latency_ms=ai_result.get("latency_ms"),
    )
    db.add(assistant_msg)
    await db.flush()

    for idx, src in enumerate(ai_result.get("sources", []), 1):
        db.add(
            MessageSource(
                message_id=assistant_msg.id,
                source_index=src.get("index", idx),
                document_name=src.get("source", "unknown"),
                page=src.get("page"),
                content=src.get("content", ""),
            )
        )

    conv.updated_at = datetime.now(timezone.utc)
    await db.commit()

    user_res = await db.execute(
        select(Message).options(selectinload(Message.sources)).where(Message.id == user_msg.id)
    )
    asst_res = await db.execute(
        select(Message).options(selectinload(Message.sources)).where(Message.id == assistant_msg.id)
    )
    return ChatAskResponse(
        user_message=MessageOut.model_validate(user_res.scalar_one()),
        assistant_message=MessageOut.model_validate(asst_res.scalar_one()),
    )


@router.post("/conversations/{conversation_id}/chat/stream")
async def ask_in_conversation_stream(
    conversation_id: UUID,
    payload: ChatAskRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai: AIClient = Depends(get_ai_client),
    session_factory=Depends(get_session_factory),
):
    """Stream câu trả lời RAG theo từng token (SSE) và lưu kết quả vào PostgreSQL."""
    conv = await _get_owned_conversation(conversation_id, current_user.id, db)

    history_limit = max(settings.CHAT_HISTORY_LIMIT, 0)
    history: list[dict] = []
    if history_limit > 0:
        hist_res = await db.execute(
            select(Message)
            .where(Message.conversation_id == conv.id)
            .order_by(Message.created_at.desc())
            .limit(history_limit)
        )
        prior_msgs = list(reversed(hist_res.scalars().all()))
        max_chars = settings.CHAT_HISTORY_MAX_CHARS
        history = [
            {"role": m.role, "content": m.content[:max_chars]}
            for m in prior_msgs
            if m.role in ("user", "assistant") and m.content.strip()
        ]

    llm = payload.llm or conv.default_llm
    embedding = payload.embedding or conv.default_embedding
    store = payload.store or conv.default_store

    user_msg = Message(
        conversation_id=conv.id,
        role="user",
        content=payload.question,
        llm=llm,
        embedding=embedding,
        store=store,
        hybrid=payload.hybrid,
        use_agent=False,
    )
    db.add(user_msg)
    if conv.title == "Cuộc trò chuyện mới":
        conv.title = payload.question.strip()[:60]
    conv.updated_at = datetime.now(timezone.utc)
    await db.commit()

    user_res = await db.execute(
        select(Message).options(selectinload(Message.sources)).where(Message.id == user_msg.id)
    )
    user_msg_out = MessageOut.model_validate(user_res.scalar_one()).model_dump(mode="json")

    def _sse(obj: dict) -> str:
        return f"data: {json.dumps(obj, ensure_ascii=False)}\n\n"

    async def event_generator():
        yield _sse({"type": "user_message", "user_message": user_msg_out})

        sources_list: list[dict] = []
        tokens: list[str] = []
        latency_ms: int | None = None
        used_llm, used_emb, used_store = llm, embedding, store

        try:
            async for event in ai.chat_stream(
                question=payload.question,
                embedding=embedding,
                llm=llm,
                store=store,
                top_k=payload.top_k,
                hybrid=payload.hybrid,
                history=history,
            ):
                ev_type = event.get("type")
                if ev_type == "sources":
                    sources_list = event.get("sources", [])
                    used_llm = event.get("llm", llm)
                    used_emb = event.get("embedding", embedding)
                    used_store = event.get("store", store)
                    yield _sse(event)
                elif ev_type == "token":
                    delta = event.get("content", "")
                    if delta:
                        tokens.append(delta)
                        yield _sse({"type": "token", "content": delta})
                elif ev_type == "error":
                    yield _sse(event)
                    return
                elif ev_type == "done":
                    latency_ms = event.get("latency_ms")
                    if event.get("sources"):
                        sources_list = event["sources"]
                    if not tokens and event.get("answer"):
                        tokens.append(event["answer"])
        except AIServiceError as exc:
            yield _sse({"type": "error", "detail": exc.detail})
            return
        except Exception as exc:
            yield _sse({"type": "error", "detail": f"Lỗi khi stream: {exc}"})
            return

        full_answer = "".join(tokens)
        async with session_factory() as save_db:
            assistant_msg = Message(
                conversation_id=conv.id,
                role="assistant",
                content=full_answer,
                llm=used_llm,
                embedding=used_emb,
                store=used_store,
                hybrid=payload.hybrid,
                use_agent=False,
                agent_steps=[],
                latency_ms=latency_ms,
            )
            save_db.add(assistant_msg)
            await save_db.flush()

            for idx, src in enumerate(sources_list, 1):
                save_db.add(
                    MessageSource(
                        message_id=assistant_msg.id,
                        source_index=src.get("index", idx),
                        document_name=src.get("source", "unknown"),
                        page=src.get("page"),
                        content=src.get("content", ""),
                    )
                )

            conv_res = await save_db.execute(select(Conversation).where(Conversation.id == conv.id))
            conv_row = conv_res.scalar_one_or_none()
            if conv_row:
                conv_row.updated_at = datetime.now(timezone.utc)
            await save_db.commit()

            asst_res = await save_db.execute(
                select(Message).options(selectinload(Message.sources)).where(Message.id == assistant_msg.id)
            )
            asst_out = MessageOut.model_validate(asst_res.scalar_one()).model_dump(mode="json")

        yield _sse({"type": "done", "assistant_message": asst_out})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
