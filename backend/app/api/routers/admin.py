"""Router đánh giá Ragas và thống kê quản trị."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ...core.database import get_db
from ...core.security import get_current_user, require_admin
from ...models.chat import Conversation, Message
from ...models.document import Document
from ...models.feedback import EvaluationRun, Feedback
from ...models.user import User
from ...schemas.auth import AdminUserUpdate, UserOut
from ...schemas.feedback import (
    AdminStatsOut,
    ClassifyRequest,
    EvaluateRequest,
    EvaluationRunOut,
    ModelStatsItem,
)
from ...services.ai_client import AIClient, get_ai_client

router = APIRouter(prefix="/api", tags=["Evaluation & Admin"])


@router.post("/evaluate", response_model=EvaluationRunOut)
async def run_evaluation(
    payload: EvaluateRequest,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
    ai: AIClient = Depends(get_ai_client),
):
    """Chạy đánh giá Ragas trên ai-service và lưu kết quả vào PostgreSQL (Admin)."""
    metrics = await ai.evaluate(payload.model_dump())
    run = EvaluationRun(
        embedding=payload.embedding,
        llm=payload.llm,
        store=payload.store,
        judge=payload.judge,
        metrics=metrics,
        triggered_by=admin.id,
    )
    db.add(run)
    await db.commit()
    await db.refresh(run)
    return run


@router.get("/evaluate/runs", response_model=list[EvaluationRunOut])
async def list_evaluation_runs(
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Xem lịch sử các lần đánh giá Ragas (Admin)."""
    res = await db.execute(select(EvaluationRun).order_by(EvaluationRun.created_at.desc()).limit(min(limit, 100)))
    return res.scalars().all()


@router.get("/admin/stats", response_model=AdminStatsOut)
async def get_admin_stats(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Thống kê tổng quan hệ thống từ PostgreSQL (Admin)."""
    total_users = (await db.execute(select(func.count(User.id)))).scalar_one()
    total_documents = (await db.execute(select(func.count(Document.id)))).scalar_one()
    total_conversations = (await db.execute(select(func.count(Conversation.id)))).scalar_one()
    total_messages = (await db.execute(select(func.count(Message.id)))).scalar_one()

    fb_agg = (
        await db.execute(
            select(
                func.count(Feedback.id),
                func.coalesce(func.sum(case((Feedback.rating == "like", 1), else_=0)), 0),
                func.coalesce(func.sum(case((Feedback.rating == "dislike", 1), else_=0)), 0),
            )
        )
    ).one()
    total_feedbacks, like_count, dislike_count = int(fb_agg[0]), int(fb_agg[1]), int(fb_agg[2])

    avg_latency = (
        await db.execute(select(func.avg(Message.latency_ms)).where(Message.role == "assistant"))
    ).scalar_one()

    sent_rows = (
        await db.execute(
            select(Feedback.sentiment, func.count(Feedback.id))
            .where(Feedback.sentiment.is_not(None))
            .group_by(Feedback.sentiment)
        )
    ).all()
    sentiment_distribution = {str(row[0]): int(row[1]) for row in sent_rows}

    llm_rows = (
        await db.execute(
            select(
                Message.llm,
                func.count(func.distinct(Message.id)),
                func.avg(Message.latency_ms),
                func.coalesce(func.sum(case((Feedback.rating == "like", 1), else_=0)), 0),
                func.coalesce(func.sum(case((Feedback.rating == "dislike", 1), else_=0)), 0),
            )
            .outerjoin(Feedback, Feedback.message_id == Message.id)
            .where(Message.role == "assistant", Message.llm.is_not(None))
            .group_by(Message.llm)
        )
    ).all()

    by_llm = [
        ModelStatsItem(
            llm=str(r[0]),
            total_messages=int(r[1]),
            avg_latency_ms=round(float(r[2]), 2) if r[2] is not None else None,
            likes=int(r[3]),
            dislikes=int(r[4]),
        )
        for r in llm_rows
    ]

    return AdminStatsOut(
        total_users=int(total_users),
        total_documents=int(total_documents),
        total_conversations=int(total_conversations),
        total_messages=int(total_messages),
        total_feedbacks=total_feedbacks,
        like_count=like_count,
        dislike_count=dislike_count,
        avg_latency_ms=round(float(avg_latency), 2) if avg_latency is not None else None,
        sentiment_distribution=sentiment_distribution,
        by_llm=by_llm,
    )


@router.post("/classify")
async def classify_texts(
    payload: ClassifyRequest,
    _: User = Depends(get_current_user),
    ai: AIClient = Depends(get_ai_client),
):
    """Proxy phân loại cảm xúc văn bản tới ai-service."""
    return await ai.classify(payload.texts, payload.model)


@router.get("/admin/users", response_model=list[UserOut])
async def list_users(
    limit: int = 50,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Danh sách tài khoản người dùng (Admin)."""
    res = await db.execute(
        select(User).order_by(User.created_at.desc()).offset(max(offset, 0)).limit(min(max(limit, 1), 100))
    )
    return res.scalars().all()


@router.patch("/admin/users/{user_id}", response_model=UserOut)
async def update_user(
    user_id: UUID,
    payload: AdminUserUpdate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Cập nhật vai trò hoặc trạng thái hoạt động của người dùng (Admin)."""
    res = await db.execute(select(User).where(User.id == user_id))
    user = res.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy người dùng")
    if user.id == admin.id and payload.is_active is False:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể tự khóa tài khoản đang đăng nhập",
        )
    if payload.role is not None:
        user.role = payload.role
    if payload.is_active is not None:
        user.is_active = payload.is_active
    await db.commit()
    await db.refresh(user)
    return user
