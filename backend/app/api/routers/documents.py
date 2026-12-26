"""Router quản lý tài liệu và lập chỉ mục (ingest)."""
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ...core.database import get_db, get_session_factory
from ...core.security import (
    get_current_user,
    require_admin,
    sanitize_upload_filename,
    validate_upload_size,
)
from ...models.document import Document, IngestRun
from ...models.user import User
from ...schemas.document import DocumentOut, IngestRequest, IngestRunOut
from ...services.ai_client import AIClient, AIServiceError, get_ai_client

router = APIRouter(prefix="/api", tags=["Documents & Ingest"])


async def _run_ingest_background(
    run_id: UUID,
    embedding: str,
    store: str,
    ai: AIClient,
    session_factory,
) -> None:
    async with session_factory() as db:
        res = await db.execute(select(IngestRun).where(IngestRun.id == run_id))
        run = res.scalar_one_or_none()
        if not run:
            return
        try:
            result = await ai.ingest(embedding, store)
            run.status = "success"
            run.chunks_count = result.get("chunks")
            run.files_count = result.get("files")
            run.errors = result.get("errors", [])
        except AIServiceError as exc:
            run.status = "failed"
            run.errors = [exc.detail]
        except Exception as exc:
            run.status = "failed"
            run.errors = [str(exc)]
        await db.commit()


@router.get("/documents", response_model=list[DocumentOut])
async def list_documents(
    sync: bool = True,
    q: str | None = None,
    folder: str | None = None,
    limit: int = 50,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
    ai: AIClient = Depends(get_ai_client),
):
    """Liệt kê tài liệu; hỗ trợ đồng bộ từ ai-service, tìm kiếm và phân trang."""
    if sync:
        try:
            remote_docs = await ai.list_documents()
            existing_res = await db.execute(select(Document))
            existing_map = {d.filename: d for d in existing_res.scalars().all()}
            changed = False
            for item in remote_docs:
                name = item["name"]
                if name not in existing_map:
                    db.add(
                        Document(
                            filename=name,
                            folder=item.get("folder", "raw"),
                            size_bytes=item.get("size", 0),
                        )
                    )
                    changed = True
                else:
                    doc = existing_map[name]
                    new_size = item.get("size", doc.size_bytes)
                    new_folder = item.get("folder", doc.folder)
                    if doc.size_bytes != new_size or doc.folder != new_folder:
                        doc.size_bytes = new_size
                        doc.folder = new_folder
                        changed = True
            if changed:
                await db.commit()
        except AIServiceError:
            pass

    stmt = select(Document)
    if q and q.strip():
        stmt = stmt.where(Document.filename.ilike(f"%{q.strip()}%"))
    if folder and folder.strip():
        stmt = stmt.where(Document.folder == folder.strip())
    stmt = stmt.order_by(Document.created_at.desc()).offset(max(offset, 0)).limit(min(max(limit, 1), 100))
    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("/documents", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
    ai: AIClient = Depends(get_ai_client),
):
    """Kiểm tra an toàn file, tải lên ai-service và lưu metadata vào PostgreSQL (Admin)."""
    safe_name = sanitize_upload_filename(file.filename)
    content = await file.read()
    validate_upload_size(content)

    uploaded = await ai.upload_document(safe_name, content, file.content_type)
    filename = uploaded["name"]
    size_bytes = uploaded["size"]

    res = await db.execute(select(Document).where(Document.filename == filename))
    doc = res.scalar_one_or_none()
    if doc:
        doc.size_bytes = size_bytes
        doc.folder = "raw"
        doc.uploaded_by = admin.id
    else:
        doc = Document(
            filename=filename,
            folder="raw",
            size_bytes=size_bytes,
            uploaded_by=admin.id,
        )
        db.add(doc)
    await db.commit()
    await db.refresh(doc)
    return doc


@router.delete("/documents/{document_id}")
async def delete_document(
    document_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
    ai: AIClient = Depends(get_ai_client),
):
    """Xóa tài liệu khỏi ai-service (data/raw) và PostgreSQL (Admin)."""
    res = await db.execute(select(Document).where(Document.id == document_id))
    doc = res.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài liệu")

    await ai.delete_document(doc.filename)
    await db.delete(doc)
    await db.commit()
    return {"deleted": doc.filename, "id": str(doc.id)}


@router.post("/ingest", response_model=IngestRunOut)
async def trigger_ingest(
    payload: IngestRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
    ai: AIClient = Depends(get_ai_client),
    session_factory=Depends(get_session_factory),
):
    """Kích hoạt lập chỉ mục trên ai-service (đồng bộ hoặc chạy nền) và lưu lịch sử (Admin)."""
    run = IngestRun(
        embedding=payload.embedding,
        store=payload.store,
        status="running",
        triggered_by=admin.id,
    )
    db.add(run)
    await db.commit()
    await db.refresh(run)

    if payload.background:
        background_tasks.add_task(
            _run_ingest_background,
            run.id,
            payload.embedding,
            payload.store,
            ai,
            session_factory,
        )
        return run

    try:
        result = await ai.ingest(payload.embedding, payload.store)
    except AIServiceError as exc:
        run.status = "failed"
        run.errors = [exc.detail]
        await db.commit()
        raise

    run.status = "success"
    run.chunks_count = result.get("chunks")
    run.files_count = result.get("files")
    run.errors = result.get("errors", [])
    await db.commit()
    await db.refresh(run)
    return run


@router.get("/ingest/runs", response_model=list[IngestRunOut])
async def list_ingest_runs(
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Xem lịch sử các lần lập chỉ mục gần nhất (Admin)."""
    res = await db.execute(select(IngestRun).order_by(IngestRun.created_at.desc()).limit(min(limit, 100)))
    return res.scalars().all()


@router.get("/ingest/runs/{run_id}", response_model=IngestRunOut)
async def get_ingest_run(
    run_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Tra cứu trạng thái của một lần lập chỉ mục cụ thể (Admin)."""
    res = await db.execute(select(IngestRun).where(IngestRun.id == run_id))
    run = res.scalar_one_or_none()
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lịch sử ingest")
    return run
