import httpx
import pytest

from app.api.v1.evidence import get_evidence_service
from app.main import create_app
from app.schemas.evidence import EvidenceRequest, EvidenceResponse, WebEvidence


class FakeService:
    async def search(self, request: EvidenceRequest, api_key: str) -> EvidenceResponse:
        assert api_key == "one-time-key"
        return EvidenceResponse(
            items=[
                WebEvidence(
                    title="fixture",
                    excerpt="short",
                    url="https://example.org/fixture",
                    retrievedAt="2026-11-17T00:00:00Z",
                    domain="example.org",
                    sourceTier="web",
                )
            ]
        )


@pytest.mark.asyncio
async def test_evidence_endpoint_requires_a_request_scoped_key() -> None:
    app = create_app()
    app.dependency_overrides[get_evidence_service] = lambda: FakeService()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/v1/evidence",
            json={"provider": "tavily", "query": "秋江"},
        )

    assert response.status_code == 401
    assert "one-time-key" not in response.text


@pytest.mark.asyncio
async def test_evidence_key_is_passed_only_in_memory_header() -> None:
    app = create_app()
    app.dependency_overrides[get_evidence_service] = lambda: FakeService()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/v1/evidence",
            headers={"X-Search-Key": "one-time-key"},
            json={"provider": "tavily", "query": "秋江"},
        )

    assert response.status_code == 200
    assert response.json()["data"]["items"][0]["sourceTier"] == "web"
    assert "one-time-key" not in response.text
