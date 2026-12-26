"""HTTP Client giao tiếp bất đồng bộ với AI Service."""
import json
from collections.abc import AsyncIterator
from typing import Any

import httpx
from fastapi import HTTPException, status

from ..core.config import settings


class AIServiceError(HTTPException):
    """Lỗi khi gọi AI Service."""

    def __init__(self, status_code: int, detail: str):
        super().__init__(status_code=status_code, detail=detail)


class AIClient:
    """Client bọc các lời gọi REST tới ai-service."""

    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.AI_SERVICE_URL).rstrip("/")

    async def _request(
        self,
        method: str,
        path: str,
        *,
        timeout: float | None = None,
        **kwargs: Any,
    ) -> Any:
        url = f"{self.base_url}{path}"
        req_timeout = timeout or settings.AI_REQUEST_TIMEOUT
        try:
            async with httpx.AsyncClient(timeout=req_timeout) as client:
                resp = await client.request(method, url, **kwargs)
        except httpx.TimeoutException as exc:
            raise AIServiceError(status.HTTP_504_GATEWAY_TIMEOUT, f"AI service timeout tại {path}") from exc
        except httpx.RequestError as exc:
            raise AIServiceError(
                status.HTTP_502_BAD_GATEWAY, f"Không thể kết nối AI service ({self.base_url}): {exc}"
            ) from exc

        if resp.status_code >= 400:
            try:
                detail = resp.json().get("detail", resp.text)
            except Exception:
                detail = resp.text
            raise AIServiceError(resp.status_code, str(detail))
        return resp.json()

    async def health(self) -> dict:
        return await self._request("GET", "/health", timeout=5.0)

    async def get_models(self) -> dict:
        return await self._request("GET", "/models", timeout=10.0)

    async def list_documents(self) -> list[dict]:
        return await self._request("GET", "/documents", timeout=15.0)

    async def upload_document(self, filename: str, content: bytes, content_type: str | None) -> dict:
        files = {"file": (filename, content, content_type or "application/octet-stream")}
        return await self._request("POST", "/documents", files=files, timeout=60.0)

    async def delete_document(self, filename: str) -> dict:
        return await self._request("DELETE", f"/documents/{filename}", timeout=15.0)

    async def ingest(self, embedding: str, store: str) -> dict:
        return await self._request(
            "POST",
            "/ingest",
            json={"embedding": embedding, "store": store},
            timeout=settings.AI_INGEST_TIMEOUT,
        )

    async def chat(
        self,
        *,
        question: str,
        embedding: str,
        llm: str,
        store: str,
        top_k: int,
        hybrid: bool,
        use_agent: bool = False,
        history: list[dict] | None = None,
    ) -> dict:
        path = "/agent/chat" if use_agent else "/chat"
        payload = {
            "question": question,
            "embedding": embedding,
            "llm": llm,
            "store": store,
            "top_k": top_k,
            "hybrid": hybrid,
            "history": history or [],
        }
        return await self._request("POST", path, json=payload)

    async def chat_stream(
        self,
        *,
        question: str,
        embedding: str,
        llm: str,
        store: str,
        top_k: int,
        hybrid: bool,
        history: list[dict] | None = None,
    ) -> AsyncIterator[dict]:
        """Stream sự kiện SSE (sources -> token... -> done) từ ai-service /chat/stream."""
        url = f"{self.base_url}/chat/stream"
        payload = {
            "question": question,
            "embedding": embedding,
            "llm": llm,
            "store": store,
            "top_k": top_k,
            "hybrid": hybrid,
            "history": history or [],
        }
        try:
            async with httpx.AsyncClient(timeout=settings.AI_REQUEST_TIMEOUT) as client:
                async with client.stream("POST", url, json=payload) as resp:
                    if resp.status_code >= 400:
                        raw = await resp.aread()
                        try:
                            detail = json.loads(raw.decode("utf-8")).get("detail", raw.decode("utf-8", "replace"))
                        except Exception:
                            detail = raw.decode("utf-8", "replace")
                        raise AIServiceError(resp.status_code, str(detail))
                    async for line in resp.aiter_lines():
                        if not line or not line.startswith("data:"):
                            continue
                        data_str = line[5:].strip()
                        if not data_str:
                            continue
                        try:
                            yield json.loads(data_str)
                        except json.JSONDecodeError:
                            continue
        except AIServiceError:
            raise
        except httpx.TimeoutException as exc:
            raise AIServiceError(status.HTTP_504_GATEWAY_TIMEOUT, "AI service timeout khi stream") from exc
        except httpx.RequestError as exc:
            raise AIServiceError(
                status.HTTP_502_BAD_GATEWAY, f"Không thể kết nối AI service ({self.base_url}): {exc}"
            ) from exc

    async def classify(self, texts: list[str], model: str = "phobert") -> list[dict]:
        return await self._request(
            "POST",
            "/classify",
            json={"texts": texts, "model": model},
            timeout=60.0,
        )

    async def feedback(self, *, question: str, answer: str, rating: str, note: str) -> dict:
        return await self._request(
            "POST",
            "/feedback",
            json={"question": question, "answer": answer, "rating": rating, "note": note},
            timeout=30.0,
        )

    async def evaluate(self, payload: dict) -> dict:
        return await self._request(
            "POST",
            "/evaluate",
            json=payload,
            timeout=settings.AI_INGEST_TIMEOUT,
        )


ai_client = AIClient()


def get_ai_client() -> AIClient:
    """Dependency trả về AIClient (dễ override khi test)."""
    return ai_client
