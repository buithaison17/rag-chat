"""Embedding + index ChromaDB/FAISS, tách riêng cho từng mô hình embedding."""
import json
import shutil
import threading
from functools import lru_cache

from langchain_core.documents import Document
from langchain_core.embeddings import Embeddings
from rank_bm25 import BM25Okapi

from . import config
from .ingestion import build_chunks

EMBEDDINGS = {
    "gemini": config.GEMINI_EMBEDDING_MODEL,
    "bge-m3": "BAAI/bge-m3",
    "ada-002": "text-embedding-ada-002",
    "phobert": "vinai/phobert-base-v2",
}
STORES = ("chroma", "faiss")
_lock = threading.RLock()


class PhoBertEmbeddings(Embeddings):
    """PhoBERT + mean pooling; cần tách từ tiếng Việt trước (pyvi)."""

    def __init__(self, model_name: str):
        from sentence_transformers import SentenceTransformer, models

        word = models.Transformer(model_name, max_seq_length=256)
        pool = models.Pooling(word.get_word_embedding_dimension(), pooling_mode="mean")
        self.model = SentenceTransformer(modules=[word, pool])

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        from pyvi import ViTokenizer

        segmented = [ViTokenizer.tokenize(t) for t in texts]
        return self.model.encode(segmented, normalize_embeddings=True).tolist()

    def embed_query(self, text: str) -> list[float]:
        return self.embed_documents([text])[0]


@lru_cache(maxsize=None)
def get_embeddings(name: str) -> Embeddings:
    if name not in EMBEDDINGS:
        raise config.ServiceError(f"Embedding không hỗ trợ: {name}. Chọn: {list(EMBEDDINGS)}")
    if name == "gemini":
        key = config.env("GOOGLE_API_KEY")
        if not key:
            raise config.ServiceError("Chưa cấu hình GOOGLE_API_KEY", 503)
        from langchain_google_genai import GoogleGenerativeAIEmbeddings

        return GoogleGenerativeAIEmbeddings(model=config.GEMINI_EMBEDDING_MODEL, google_api_key=key)
    if name == "ada-002":
        if not config.env("OPENAI_API_KEY"):
            raise config.ServiceError("Chưa cấu hình OPENAI_API_KEY", 503)
        from langchain_openai import OpenAIEmbeddings

        return OpenAIEmbeddings(model=EMBEDDINGS[name])
    if name == "phobert":
        return PhoBertEmbeddings(EMBEDDINGS[name])
    from langchain_huggingface import HuggingFaceEmbeddings

    return HuggingFaceEmbeddings(model_name=EMBEDDINGS[name], encode_kwargs={"normalize_embeddings": True})


def _check_store(store: str) -> None:
    if store not in STORES:
        raise config.ServiceError(f"Vector store không hỗ trợ: {store}. Chọn: {list(STORES)}")


def _manifest(embedding: str, store: str):
    return config.PROCESSED_DIR / f"index_{store}_{embedding}.json"


def _chroma(embedding: str):
    from chromadb.config import Settings
    from langchain_chroma import Chroma

    return Chroma(
        collection_name=f"docs_{embedding}",
        embedding_function=get_embeddings(embedding),
        persist_directory=str(config.CHROMA_DIR),
        collection_metadata={"hnsw:space": "cosine"},
        client_settings=Settings(anonymized_telemetry=False, is_persistent=True,
                                 persist_directory=str(config.CHROMA_DIR)),
    )


def build_index(embedding: str, store: str) -> dict:
    """Xây lại toàn bộ index từ các tài liệu hiện có."""
    _check_store(store)
    with _lock:
        emb = get_embeddings(embedding)
        chunks, errors = build_chunks()
        if not chunks:
            raise config.ServiceError("Không có tài liệu nào đọc được trong data/raw hoặc data/docs", 409)
        _manifest(embedding, store).unlink(missing_ok=True)
        if store == "chroma":
            _chroma(embedding).delete_collection()
            _chroma(embedding).add_documents(chunks, ids=[str(c.metadata["chunk_id"]) for c in chunks])
        else:
            from langchain_community.vectorstores import FAISS

            folder = config.FAISS_DIR / embedding
            shutil.rmtree(folder, ignore_errors=True)
            FAISS.from_documents(chunks, emb).save_local(str(folder))
        data = [{"page_content": c.page_content, "metadata": c.metadata} for c in chunks]
        _manifest(embedding, store).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return {"embedding": embedding, "store": store, "chunks": len(chunks),
            "files": len({c.metadata["source"] for c in chunks}), "errors": errors}


def search(query: str, embedding: str, store: str, k: int, hybrid: bool = False) -> list[Document]:
    _check_store(store)
    get_embeddings(embedding)
    with _lock:
        manifest = _manifest(embedding, store)
        if not manifest.exists():
            raise config.ServiceError(f"Chưa có index ({embedding}, {store}). Gọi POST /ingest trước.", 409)
        n = k * 3 if hybrid else k
        if store == "chroma":
            dense = _chroma(embedding).similarity_search(query, k=n)
        else:
            from langchain_community.vectorstores import FAISS

            index = FAISS.load_local(str(config.FAISS_DIR / embedding), get_embeddings(embedding),
                                     allow_dangerous_deserialization=True)  # file do service tự tạo
            dense = index.similarity_search(query, k=n)
        if not hybrid:
            return dense
        corpus = [Document(**d) for d in json.loads(manifest.read_text(encoding="utf-8"))]
    bm25 = BM25Okapi([f"{d.metadata.get('source', '')} {d.page_content}".lower().split() for d in corpus])
    scores = bm25.get_scores(query.lower().split())
    sparse = [corpus[i] for i in sorted(range(len(corpus)), key=lambda i: -scores[i])[:n] if scores[i] > 0]
    # Reciprocal Rank Fusion
    fused, by_id = {}, {}
    for ranking in (dense, sparse):
        for rank, doc in enumerate(ranking):
            key = doc.metadata["chunk_id"]
            by_id[key] = doc
            fused[key] = fused.get(key, 0) + 1 / (60 + rank)
    return [by_id[i] for i in sorted(fused, key=fused.get, reverse=True)[:k]]
