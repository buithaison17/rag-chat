"""Test API với embedding/LLM giả: không cần API key, không tải model."""
import pytest
from fastapi.testclient import TestClient
from langchain_core.embeddings import DeterministicFakeEmbedding
from langchain_core.language_models import FakeListChatModel

from app import config, main, rag_pipeline, vectorstore


@pytest.fixture
def client(tmp_path, monkeypatch):
    for name in ("RAW_DIR", "DOCS_DIR", "PROCESSED_DIR", "CHROMA_DIR", "FAISS_DIR"):
        monkeypatch.setattr(config, name, tmp_path / name)
    monkeypatch.setattr(vectorstore, "get_embeddings", lambda name: DeterministicFakeEmbedding(size=32))
    monkeypatch.setattr(rag_pipeline, "get_llm", lambda name: FakeListChatModel(responses=["Trả lời [1]"]))
    return TestClient(main.app)


@pytest.mark.parametrize("store", ["chroma", "faiss"])
def test_full_flow(client, store):
    body = {"question": "Nghỉ phép bao nhiêu ngày?", "store": store}
    assert client.post("/chat", json=body).status_code == 409
    files = {"file": ("quy_dinh.txt", "Nhân viên được nghỉ phép 12 ngày.".encode())}
    assert client.post("/documents", files=files).status_code == 201
    assert client.post("/ingest", json={"store": store}).json()["chunks"] == 1
    assert client.post("/ingest", json={"store": store}).json()["chunks"] == 1  # không nhân đôi
    for hybrid in (False, True):
        res = client.post("/chat", json={**body, "hybrid": hybrid})
        assert res.status_code == 200, res.text
        assert res.json()["sources"][0]["source"] == "quy_dinh.txt"
        assert len(res.json()["sources"]) == 1


def test_validation(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.post("/documents", files={"file": ("a.exe", b"x")}).status_code == 415
    assert client.post("/chat", json={"question": "   "}).status_code == 422
    assert client.post("/ingest", json={"store": "abc"}).status_code == 400
