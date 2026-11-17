import httpx
import pytest

from app.api.v1.evidence import get_evidence_service
from app.main import create_app
from app.schemas.evidence import EvidenceRequest, EvidenceResponse, WebEvidence


class FakeService:
    async def search(
        self,
        request: EvidenceRequest,
        config: object,
    ) -> EvidenceResponse:
        assert request.query == "秋江"
        assert config.providerName == "deepseek"
        return EvidenceResponse(
            items=[
                WebEvidence(
                    title="秋江联想",
                    excerpt="孤舟、晚潮、归雁",
                    url="https://example.org/qiu-jiang",
                    retrievedAt="2026-11-17T00:00:00Z",
                    domain="example.org",
                )
            ]
        )


@pytest.mark.asyncio
async def test_evidence_endpoint_uses_backend_deepseek_configuration(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DEEPSEEK_API_KEY", "server-secret")
    app = create_app()
    app.dependency_overrides[get_evidence_service] = lambda: FakeService()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/v1/evidence",
            json={"query": "秋江"},
        )

    assert response.status_code == 200
    body = response.json()["data"]
    assert body["provider"] == "deepseek"
    assert body["mode"] == "web_search"
    assert body["items"][0]["sourceTier"] == "web"
    assert body["items"][0]["url"] == "https://example.org/qiu-jiang"
    assert "server-secret" not in response.text


@pytest.mark.asyncio
async def test_evidence_endpoint_reports_missing_backend_key(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post("/v1/evidence", json={"query": "秋江"})

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "AI_NOT_CONFIGURED"
