from langchain_core.language_models import FakeListChatModel

from app import classifier, config, rag_pipeline
from test_api import client  # noqa: F401


def test_agent(client, monkeypatch):
    client.post("/documents", files={"file": ("a.txt", "Nghỉ phép 12 ngày.".encode())})
    client.post("/ingest", json={})
    model = FakeListChatModel(responses=['{"tool": "search_documents", "input": "nghỉ phép"}',
                                         '{"answer": "12 ngày [1]"}'])
    monkeypatch.setattr(rag_pipeline, "get_llm", lambda name: model)
    res = client.post("/agent/chat", json={"question": "Nghỉ mấy ngày?"}).json()
    assert res["answer"] == "12 ngày [1]" and res["sources"][0]["source"] == "a.txt"


def test_lstm(client, tmp_path, monkeypatch):
    monkeypatch.setattr(config, "MODEL_DIR", tmp_path / "models")
    classifier.load.cache_clear()
    assert client.post("/classify", json={"texts": ["hay"], "model": "lstm"}).status_code == 503
    data = tmp_path / "d.tsv"
    data.write_text("rất tệ\t0\nbình thường\t1\nrất hay\t2\n" * 20, encoding="utf-8")
    assert classifier.train("lstm", data, data, epochs=30, bs=12) == 1.0
    res = client.post("/classify", json={"texts": ["rất hay"], "model": "lstm"}).json()
    assert res[0]["label"] == "tích cực"
