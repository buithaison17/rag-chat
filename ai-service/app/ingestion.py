"""Đọc PDF/DOCX/TXT/MD, làm sạch (khử header/footer lặp & ký tự rác) và chia chunk."""
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path

from docx import Document as DocxDocument
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader

from . import config

SUPPORTED = {".pdf", ".docx", ".txt", ".md"}
_PUA_AND_CTRL = re.compile(r"[\u0000-\u0008\u000b\u000c\u000e-\u001f\u00ad\uf000-\uf8ff]")


def clean_text(text: str) -> str:
    text = unicodedata.normalize("NFC", text).replace("\r\n", "\n")
    text = re.sub(r"\[cite:[^\]]*\]", "", text)
    # Loại bỏ ký tự Private-Use Area (MathType/font lỗi) & ký tự điều khiển ẩn gây nhiễu tokenizer
    text = _PUA_AND_CTRL.sub(" ", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n[ \t]+", "\n", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def _dedupe_pdf_headers(pages: list[tuple[int | None, str]]) -> list[tuple[int | None, str]]:
    """Loại bỏ các dòng header/footer lặp lại trên >= 50% số trang PDF (chỉ giữ 1 lần ở trang đầu)."""
    if len(pages) < 3:
        return pages

    line_page_counts: Counter[str] = Counter()
    cleaned_pages = [(p, clean_text(raw)) for p, raw in pages]
    for _, text in cleaned_pages:
        unique_lines = {ln.strip() for ln in text.splitlines() if len(ln.strip()) >= 4}
        for ln in unique_lines:
            line_page_counts[ln] += 1

    threshold = max(3, int(len(cleaned_pages) * 0.5))
    repeated = {ln for ln, cnt in line_page_counts.items() if cnt >= threshold}
    if not repeated:
        return cleaned_pages

    seen_once: set[str] = set()
    result: list[tuple[int | None, str]] = []
    for page, text in cleaned_pages:
        kept: list[str] = []
        for ln in text.splitlines():
            s = ln.strip()
            if s in repeated:
                if s not in seen_once:
                    seen_once.add(s)
                    kept.append(s)
            else:
                kept.append(ln)
        result.append((page, "\n".join(kept).strip()))
    return result


def load_file(file: Path) -> list[Document]:
    ext = file.suffix.lower()
    if ext == ".pdf":
        raw_pages = [(i, p.extract_text() or "") for i, p in enumerate(PdfReader(file).pages, 1)]
        pages = _dedupe_pdf_headers(raw_pages)
    elif ext == ".docx":
        doc = DocxDocument(str(file))
        lines = [p.text for p in doc.paragraphs]
        lines += [" | ".join(c.text for c in r.cells) for t in doc.tables for r in t.rows]
        pages = [(None, clean_text("\n".join(lines)))]
    else:
        pages = [(None, clean_text(file.read_text(encoding="utf-8-sig", errors="replace")))]

    out = []
    display_name = unicodedata.normalize("NFC", file.name)
    for idx, (page, text) in enumerate(pages):
        if text:
            if idx == 0:
                text = f"[Tài liệu: {display_name}]\n{text}"
            meta = {"source": file.name}
            if page:
                meta["page"] = page
            out.append(Document(page_content=text, metadata=meta))
    return out


def list_files() -> list[Path]:
    files = []
    for folder in (config.RAW_DIR, config.DOCS_DIR):
        if folder.exists():
            files += [f for f in sorted(folder.rglob("*")) if f.is_file() and f.suffix.lower() in SUPPORTED]
    return files


def build_chunks() -> tuple[list[Document], list[str]]:
    """Trả về (chunks, danh sách file lỗi)."""
    docs, errors = [], []
    for file in list_files():
        try:
            docs += load_file(file)
        except Exception as exc:  # một file hỏng không làm dừng cả lô
            errors.append(f"{file.name}: {exc}")
    splitter = RecursiveCharacterTextSplitter(chunk_size=config.CHUNK_SIZE, chunk_overlap=config.CHUNK_OVERLAP)
    chunks = splitter.split_documents(docs)
    for i, chunk in enumerate(chunks):
        chunk.metadata["chunk_id"] = i
    config.PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    with open(config.PROCESSED_DIR / "chunks.jsonl", "w", encoding="utf-8") as f:
        for c in chunks:
            f.write(json.dumps({"text": c.page_content, **c.metadata}, ensure_ascii=False) + "\n")
    return chunks, errors
