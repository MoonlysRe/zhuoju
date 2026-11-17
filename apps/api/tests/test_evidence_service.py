import json

import httpx
import pytest

from app.schemas.evidence import EvidenceRequest
from app.services.evidence_service import DeepSeekSearchError, EvidenceService
from app.services.llm.base import LlmConfig


@pytest.mark.asyncio
async def test_evidence_service_calls_deepseek_search_with_backend_key() -> None:
    captured: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["authorization"] = request.headers["Authorization"]
        captured["body"] = json.loads(request.content)
        return httpx.Response(
            200,
            json={
                "results": [
                    {
                        "title": "秋江古诗材料",
                        "url": "https://example.org/autumn-river",
                        "snippet": "秋江、归雁与孤舟的古典写法。",
                        "summary": "页面整理了秋江、归舟和归雁的传统意象。",
                        "content": "",
                        "site_name": "古籍资料站",
                        "date": "2026-01-01T00:00:00Z",
                        "authority": 3,
                        "rerank_score": 2.4,
                    }
                ]
            },
            request=request,
        )

    service = EvidenceService(transport=httpx.MockTransport(handler))
    response = await service.search(
        EvidenceRequest(query="秋江 归雁", limit=8),
        LlmConfig(
            providerName="deepseek",
            baseUrl="https://api.deepseek.com",
            model="deepseek-flash",
            apiKey="server-secret",
        ),
    )

    assert captured["url"] == "https://api.deepseek.com/v1/tools/search"
    assert captured["authorization"] == "Bearer server-secret"
    assert captured["body"] == {
        "query": "秋江 归雁",
        "count": 8,
        "need_content": False,
    }
    assert response.provider == "deepseek"
    assert response.mode == "web_search"
    assert response.items[0].sourceTier == "web"
    assert response.items[0].title == "秋江古诗材料"
    assert response.items[0].authority == 3
    assert response.items[0].siteName == "古籍资料站"


@pytest.mark.asyncio
async def test_evidence_service_maps_deepseek_quota_error() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(402, json={"error": {"code": "insufficient_balance"}})

    service = EvidenceService(transport=httpx.MockTransport(handler))
    with pytest.raises(DeepSeekSearchError, match="余额不足"):
        await service.search(
            EvidenceRequest(query="秋江", limit=8),
            LlmConfig(
                providerName="deepseek",
                baseUrl="https://api.deepseek.com",
                model="deepseek-flash",
                apiKey="server-secret",
            ),
        )
