"""Kiểm thử toàn bộ API Backend (Auth, Security, RBAC, Documents, Ingest, Multi-turn Chat, Feedback, Admin)."""
import pytest
from httpx import AsyncClient

from app.core.config import settings


@pytest.mark.asyncio
async def test_health_and_security_headers(client: AsyncClient):
    resp = await client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["database"] == "ok"
    assert data["ai_service"] == "ok"
    # OWASP Security Headers
    assert resp.headers.get("x-content-type-options") == "nosniff"
    assert resp.headers.get("x-frame-options") == "DENY"
    assert resp.headers.get("referrer-policy") == "strict-origin-when-cross-origin"


@pytest.mark.asyncio
async def test_auth_register_login_me_and_change_password(client: AsyncClient):
    reg = await client.post(
        "/api/auth/register",
        json={"email": "alice@example.com", "username": "alice", "password": "secret123"},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert reg.json()["user"]["role"] == "user"

    # Duplicate register
    dup = await client.post(
        "/api/auth/register",
        json={"email": "alice@example.com", "username": "alice", "password": "secret123"},
    )
    assert dup.status_code == 409

    # Login by email
    login = await client.post(
        "/api/auth/login",
        json={"username_or_email": "alice@example.com", "password": "secret123"},
    )
    assert login.status_code == 200

    # Wrong password
    bad = await client.post(
        "/api/auth/login",
        json={"username_or_email": "alice", "password": "wrong"},
    )
    assert bad.status_code == 401

    # /me
    me = await client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "alice@example.com"

    # Change password (wrong current password)
    bad_cp = await client.post(
        "/api/auth/change-password",
        headers=headers,
        json={"current_password": "wrong", "new_password": "newpassword123"},
    )
    assert bad_cp.status_code == 400

    # Change password (success)
    cp = await client.post(
        "/api/auth/change-password",
        headers=headers,
        json={"current_password": "secret123", "new_password": "newpassword123"},
    )
    assert cp.status_code == 200
    login_new = await client.post(
        "/api/auth/login",
        json={"username_or_email": "alice", "password": "newpassword123"},
    )
    assert login_new.status_code == 200


@pytest.mark.asyncio
async def test_rbac_and_admin_user_management(client: AsyncClient, user_headers: dict, admin_headers: dict):
    assert (await client.post("/api/ingest", headers=user_headers, json={})).status_code == 403
    assert (await client.get("/api/admin/stats", headers=user_headers)).status_code == 403
    assert (await client.get("/api/admin/users", headers=user_headers)).status_code == 403

    users_resp = await client.get("/api/admin/users", headers=admin_headers)
    assert users_resp.status_code == 200
    users = users_resp.json()
    target_user = next(u for u in users if u["username"] == "user_test")
    admin_user = next(u for u in users if u["username"] == "admin_test")

    # Admin cannot deactivate self
    self_lock = await client.patch(
        f"/api/admin/users/{admin_user['id']}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert self_lock.status_code == 400

    # Admin locks user -> user token immediately rejected
    lock = await client.patch(
        f"/api/admin/users/{target_user['id']}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert lock.status_code == 200
    assert lock.json()["is_active"] is False
    assert (await client.get("/api/auth/me", headers=user_headers)).status_code == 401


@pytest.mark.asyncio
async def test_upload_hardening_and_background_ingest(
    client: AsyncClient, admin_headers: dict, user_headers: dict, fake_ai
):
    # Unsupported extension blocked with 415
    bad_ext = await client.post(
        "/api/documents",
        headers=admin_headers,
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad_ext.status_code == 415

    # Path traversal sanitized
    up = await client.post(
        "/api/documents",
        headers=admin_headers,
        files={"file": ("../../guide.txt", b"Noi dung tai lieu noi bo", "text/plain")},
    )
    assert up.status_code == 201
    doc_id = up.json()["id"]
    assert up.json()["filename"] == "guide.txt"

    # Search documents
    docs = await client.get("/api/documents?q=guide", headers=user_headers)
    assert docs.status_code == 200
    assert len(docs.json()) == 1

    # Sync ingest
    ing = await client.post(
        "/api/ingest",
        headers=admin_headers,
        json={"embedding": "bge-m3", "store": "chroma"},
    )
    assert ing.status_code == 200
    assert ing.json()["status"] == "success"

    # Background ingest + get status by run_id
    bg_ing = await client.post(
        "/api/ingest",
        headers=admin_headers,
        json={"embedding": "phobert", "store": "faiss", "background": True},
    )
    assert bg_ing.status_code == 200
    run_id = bg_ing.json()["id"]
    run_detail = await client.get(f"/api/ingest/runs/{run_id}", headers=admin_headers)
    assert run_detail.status_code == 200
    assert run_detail.json()["status"] == "success"
    assert run_detail.json()["chunks_count"] == 12

    # Delete document
    dele = await client.delete(f"/api/documents/{doc_id}", headers=admin_headers)
    assert dele.status_code == 200


@pytest.mark.asyncio
async def test_multi_turn_chat_history_and_agent_steps(
    client: AsyncClient, user_headers: dict, admin_headers: dict, fake_ai
):
    conv = await client.post("/api/conversations", headers=user_headers, json={})
    conv_id = conv.json()["id"]

    # Turn 1 (history must be empty)
    ask1 = await client.post(
        f"/api/conversations/{conv_id}/chat",
        headers=user_headers,
        json={"question": "Kiến trúc hệ thống gồm mấy tầng?", "hybrid": True},
    )
    assert ask1.status_code == 200
    assert fake_ai.chat_calls[0]["history"] == []

    # Turn 2 with Agent (history must contain Turn 1 user + assistant messages in order)
    ask2 = await client.post(
        f"/api/conversations/{conv_id}/chat",
        headers=user_headers,
        json={"question": "Tầng 2 làm nhiệm vụ gì?", "use_agent": True},
    )
    assert ask2.status_code == 200
    assert len(fake_ai.chat_calls[1]["history"]) == 2
    assert fake_ai.chat_calls[1]["history"][0]["role"] == "user"
    assert fake_ai.chat_calls[1]["history"][0]["content"] == "Kiến trúc hệ thống gồm mấy tầng?"
    assert fake_ai.chat_calls[1]["history"][1]["role"] == "assistant"
    assert ask2.json()["assistant_message"]["use_agent"] is True
    assert len(ask2.json()["assistant_message"]["agent_steps"]) == 1

    # Search conversations
    convs = await client.get("/api/conversations?q=Kiến trúc", headers=user_headers)
    assert convs.status_code == 200
    assert len(convs.json()) == 1

    # Isolation: another user cannot access conversation
    assert (await client.get(f"/api/conversations/{conv_id}", headers=admin_headers)).status_code == 404


@pytest.mark.asyncio
async def test_chat_stream_sse_and_persistence(client: AsyncClient, user_headers: dict):
    conv = await client.post("/api/conversations", headers=user_headers, json={})
    conv_id = conv.json()["id"]

    resp = await client.post(
        f"/api/conversations/{conv_id}/chat/stream",
        headers=user_headers,
        json={"question": "Kiến trúc gồm mấy tầng?", "hybrid": True},
    )
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("text/event-stream")
    body = resp.text
    assert '"type": "user_message"' in body
    assert '"type": "sources"' in body
    assert '"type": "token"' in body
    assert '"type": "done"' in body

    detail = await client.get(f"/api/conversations/{conv_id}", headers=user_headers)
    assert detail.status_code == 200
    msgs = detail.json()["messages"]
    assert len(msgs) == 2
    assert msgs[1]["content"] == "Trả lời stream cho: Kiến trúc gồm mấy tầng? [1]"
    assert len(msgs[1]["sources"]) == 1


@pytest.mark.asyncio
async def test_rate_limit_middleware(client: AsyncClient, user_headers: dict):
    conv = await client.post("/api/conversations", headers=user_headers, json={})
    conv_id = conv.json()["id"]

    orig_enabled = settings.RATE_LIMIT_ENABLED
    orig_limit = settings.RATE_LIMIT_CHAT_PER_MINUTE
    settings.RATE_LIMIT_ENABLED = True
    settings.RATE_LIMIT_CHAT_PER_MINUTE = 2
    try:
        r1 = await client.post(
            f"/api/conversations/{conv_id}/chat",
            headers={**user_headers, "x-forwarded-for": "10.0.0.99"},
            json={"question": "Câu 1"},
        )
        r2 = await client.post(
            f"/api/conversations/{conv_id}/chat",
            headers={**user_headers, "x-forwarded-for": "10.0.0.99"},
            json={"question": "Câu 2"},
        )
        r3 = await client.post(
            f"/api/conversations/{conv_id}/chat",
            headers={**user_headers, "x-forwarded-for": "10.0.0.99"},
            json={"question": "Câu 3"},
        )
        assert r1.status_code == 200
        assert r2.status_code == 200
        assert r3.status_code == 429
        assert "retry-after" in r3.headers
    finally:
        settings.RATE_LIMIT_ENABLED = orig_enabled
        settings.RATE_LIMIT_CHAT_PER_MINUTE = orig_limit


@pytest.mark.asyncio
async def test_feedback_classify_evaluate_and_stats(
    client: AsyncClient, user_headers: dict, admin_headers: dict, fake_ai
):
    # Classify proxy
    cls_resp = await client.post(
        "/api/classify",
        headers=user_headers,
        json={"texts": ["Hệ thống rất hữu ích"], "model": "phobert"},
    )
    assert cls_resp.status_code == 200
    assert cls_resp.json()[0]["label"] == "tích cực"

    conv = await client.post("/api/conversations", headers=user_headers, json={})
    conv_id = conv.json()["id"]
    ask = await client.post(
        f"/api/conversations/{conv_id}/chat",
        headers=user_headers,
        json={"question": "Tài liệu có những gì?"},
    )
    asst_msg_id = ask.json()["assistant_message"]["id"]

    fb = await client.post(
        f"/api/messages/{asst_msg_id}/feedback",
        headers=user_headers,
        json={"rating": "like", "note": "Chính xác"},
    )
    assert fb.status_code == 201
    assert fb.json()["sentiment"] == "positive"

    # Filter feedbacks
    fb_list = await client.get("/api/feedbacks?rating=like", headers=admin_headers)
    assert fb_list.status_code == 200
    assert len(fb_list.json()) == 1

    # Evaluate
    ev = await client.post(
        "/api/evaluate",
        headers=admin_headers,
        json={
            "embedding": "bge-m3",
            "llm": "gemini",
            "store": "chroma",
            "samples": [{"question": "Q1", "ground_truth": "A1"}],
        },
    )
    assert ev.status_code == 200

    # Admin stats
    stats = await client.get("/api/admin/stats", headers=admin_headers)
    assert stats.status_code == 200
    assert stats.json()["like_count"] == 1
