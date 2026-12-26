"""FastAPI endpoints của AI service."""
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from . import agent, config, evaluate, ingestion, rag_pipeline, vectorstore

app = FastAPI(title="RAG Document QA - AI Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])
log = logging.getLogger("ai-service")


class IndexOptions(BaseModel):
    embedding: str = config.DEFAULT_EMBEDDING
    store: str = config.DEFAULT_STORE


class HistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatRequest(IndexOptions):
    question: str = Field(min_length=1, max_length=2000, pattern=r"\S")
    llm: str = config.DEFAULT_LLM
    top_k: int = Field(config.TOP_K, ge=1, le=20)
    hybrid: bool = False
    history: list[HistoryMessage] = Field(default_factory=list, max_length=30)


class Sample(BaseModel):
    question: str = Field(min_length=1)
    ground_truth: str = Field(min_length=1)


class EvaluateRequest(IndexOptions):
    llm: str = config.DEFAULT_LLM
    judge: str = "gemini"
    samples: list[Sample] = Field(min_length=1, max_length=50)


class Feedback(BaseModel):
    question: str
    answer: str
    rating: Literal["like", "dislike"]
    note: str = ""


@app.exception_handler(config.ServiceError)
def service_error(_: Request, exc: config.ServiceError):
    return JSONResponse({"detail": str(exc)}, status_code=exc.status)


@app.exception_handler(Exception)
def unexpected_error(_: Request, exc: Exception):
    log.exception("Lỗi không xác định", exc_info=exc)
    return JSONResponse({"detail": f"{type(exc).__name__}: {exc}"}, status_code=500)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/models")
def models():
    return {"embeddings": list(vectorstore.EMBEDDINGS), "llms": list(rag_pipeline.LLMS),
            "stores": list(vectorstore.STORES),
            "defaults": {"embedding": config.DEFAULT_EMBEDDING, "llm": config.DEFAULT_LLM,
                         "store": config.DEFAULT_STORE}}


@app.get("/documents")
def documents():
    return [{"name": f.name, "size": f.stat().st_size, "folder": f.parent.name} for f in ingestion.list_files()]


@app.post("/documents", status_code=201)
def upload(file: UploadFile = File(...)):
    """Lưu file vào data/raw; sau đó gọi /ingest để lập chỉ mục."""
    name = Path((file.filename or "").replace("\\", "/")).name
    if Path(name).suffix.lower() not in ingestion.SUPPORTED:
        raise config.ServiceError(f"Chỉ hỗ trợ: {sorted(ingestion.SUPPORTED)}", 415)
    data = file.file.read(config.MAX_UPLOAD_MB * 1024 * 1024 + 1)
    if len(data) > config.MAX_UPLOAD_MB * 1024 * 1024:
        raise config.ServiceError(f"File vượt quá {config.MAX_UPLOAD_MB} MB", 413)
    config.RAW_DIR.mkdir(parents=True, exist_ok=True)
    (config.RAW_DIR / name).write_bytes(data)
    return {"name": name, "size": len(data)}


@app.delete("/documents/{name}")
def delete_document(name: str):
    """Chỉ xóa file trong data/raw; gọi lại /ingest cho mọi index đang dùng."""
    target = config.RAW_DIR / Path(name).name
    if not target.is_file():
        raise config.ServiceError("Không tìm thấy tài liệu trong data/raw", 404)
    target.unlink()
    return {"deleted": target.name}


@app.post("/ingest")
def ingest(req: IndexOptions):
    return vectorstore.build_index(req.embedding, req.store)


@app.post("/chat")
def chat(req: ChatRequest):
    history = [m.model_dump() for m in req.history]
    return rag_pipeline.answer(
        req.question, req.embedding, req.llm, req.store, req.top_k, req.hybrid, history=history
    )


@app.post("/chat/stream")
def chat_stream(req: ChatRequest):
    history = [m.model_dump() for m in req.history]
    # Khởi tạo generator trước khi mở StreamingResponse để lỗi nghiệp vụ (409/400/503) trả đúng mã HTTP
    gen = rag_pipeline.stream_answer(
        req.question, req.embedding, req.llm, req.store, req.top_k, req.hybrid, history=history
    )
    first_event = next(gen)

    def event_stream():
        yield f"data: {json.dumps(first_event, ensure_ascii=False)}\n\n"
        for event in gen:
            yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


class ClassifyRequest(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=64)
    model: str = config.SENTIMENT_MODEL


@app.post("/agent/chat")
def agent_chat(req: ChatRequest):
    history = [m.model_dump() for m in req.history]
    return agent.run(req.question, req.embedding, req.llm, req.store, req.top_k, history=history)


@app.post("/classify")
def classify(req: ClassifyRequest):
    from . import classifier  # nạp torch khi cần

    return classifier.classify(req.texts, req.model)


@app.post("/evaluate")
def run_evaluation(req: EvaluateRequest):
    return evaluate.evaluate_rag([s.model_dump() for s in req.samples], req.embedding, req.llm,
                                 req.store, judge=req.judge)


@app.post("/feedback", status_code=201)
def feedback(item: Feedback):
    config.PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    record = {"time": datetime.now(timezone.utc).isoformat(), **item.model_dump()}
    if item.note.strip():
        try:
            from . import classifier

            record["sentiment"] = classifier.classify([item.note], config.SENTIMENT_MODEL)[0]["label"]
        except Exception as exc:  # không để mất phản hồi nếu chưa có mô hình
            log.warning("Bỏ qua phân loại cảm xúc: %s", exc)
    with open(config.PROCESSED_DIR / "feedback.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")
    return {"saved": True, "sentiment": record.get("sentiment")}
