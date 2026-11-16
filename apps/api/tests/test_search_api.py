import httpx
import pytest

from app.api.v1.search import get_search_service
from app.db.session import get_engine
from app.main import create_app
from app.schemas.search import SearchRequest, SearchResponse
from app.services.search import SearchResultItem


class FakeSearchService:
    async def search(self, request: SearchRequest) -> SearchResponse:
        return SearchResponse(
            items=[
                SearchResultItem(
                    id="result-1",
                    lineText="空山新雨后",
                    title="山居秋暝",
                    author="王维",
                    dynasty="唐",
                    sourceName="fixture",
                    sourceTier="primary",
                    sourceUrl="https://example.org/source",
                    score=0.9,
                    fitReason="fixture",
                )
            ],
            degraded=request.mode == "semantic",
            mode=request.mode,
        )


@pytest.mark.asyncio
async def test_search_api_returns_typed_results() -> None:
    app = create_app()
    app.dependency_overrides[get_search_service] = lambda: FakeSearchService()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/v1/search",
            json={"query": "空山", "mode": "hybrid", "limit": 10},
        )

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["items"][0]["sourceTier"] == "primary"
    assert data["mode"] == "hybrid"


@pytest.mark.asyncio
async def test_search_api_validation_is_unified() -> None:
    app = create_app()
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/v1/search",
            json={"query": "", "mode": "hybrid", "limit": 100},
        )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.asyncio
async def test_search_api_reports_missing_database_as_503(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    get_engine.cache_clear()
    app = create_app()
    transport = httpx.ASGITransport(app=app)

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/v1/search",
            json={"query": "空山", "mode": "keyword", "limit": 10},
        )

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "HTTP_503"
