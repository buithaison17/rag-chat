"""Router thu thập và quản lý phản hồi người dùng."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ...core.database import get_db
from ...core.security import get_current_user, require_admin
from ...models.chat import Conversation, Message
from ...models.feedback import Feedback
from ...models.user import User
from ...schemas.feedback import FeedbackCreate, FeedbackOut
from ...services.ai_client import AIClient, AIServiceError, get_ai_client

router = APIRouter(prefix="/api", tags=["Feedback"])


@router.post("/messages/{message_id}/feedback", response_model=FeedbackOut, status_code=status.HTTP_201_CREATED)
async def submit_feedback(
    message_id: UUID,
    payload: FeedbackCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai: AIClient = Depends(get_ai_client),
):
    """Gửi đánh giá like/dislike cho câu trả lời của trợ lý và phân loại cảm xúc."""
    res = await db.execute(
        select(Message, Conversation)
        .join(Conversation, Message.conversation_id == Conversation.id)
        .where(Message.id == message_id, Conversation.user_id == current_user.id)
    )
    row = res.first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tin nhắn")
    assistant_msg, conv = row
    if assistant_msg.role != "assistant":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chỉ có thể đánh giá câu trả lời của trợ lý",
        )

    # Tìm câu hỏi liền trước đó trong cùng cuộc trò chuyện
    q_res = await db.execute(
        select(Message)
        .where(
            Message.conversation_id == conv.id,
            Message.role == "user",
            Message.created_at <= assistant_msg.created_at,
        )
        .order_by(Message.created_at.desc())
        .limit(1)
    )
    user_msg = q_res.scalar_one_or_none()
    question_text = user_msg.content if user_msg else ""

    sentiment = None
    try:
        ai_resp = await ai.feedback(
            question=question_text,
            answer=assistant_msg.content,
            rating=payload.rating,
            note=payload.note,
        )
        sentiment = ai_resp.get("sentiment")
    except AIServiceError:
        # Không làm mất feedback nếu ai-service tạm lỗi
        pass

    fb = Feedback(
        message_id=assistant_msg.id,
        user_id=current_user.id,
        rating=payload.rating,
        note=payload.note,
        sentiment=sentiment,
    )
    db.add(fb)
    await db.commit()
    await db.refresh(fb)
    return fb


@router.get("/feedbacks", response_model=list[FeedbackOut])
async def list_feedbacks(
    rating: str | None = None,
    sentiment: str | None = None,
    limit: int = 50,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Xem danh sách phản hồi gần nhất (hỗ trợ lọc rating/sentiment & phân trang, Admin)."""
    stmt = select(Feedback)
    if rating:
        stmt = stmt.where(Feedback.rating == rating)
    if sentiment:
        stmt = stmt.where(Feedback.sentiment == sentiment)
    stmt = stmt.order_by(Feedback.created_at.desc()).offset(max(offset, 0)).limit(min(max(limit, 1), 200))
    res = await db.execute(stmt)
    return res.scalars().all()
