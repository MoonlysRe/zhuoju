import json
import logging

import httpx
import pytest

from app.main import create_app
from app.services.material_corpus import get_default_material_corpus_repository


@pytest.mark.asyncio
async def test_404_uses_unified_error_shape() -> None:
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/missing")

    assert response.status_code == 404
    body = response.json()
    assert body["schemaVersion"] == 1
    assert body["error"]["code"] == "NOT_FOUND"
    assert body["error"]["requestId"]
    assert response.headers["x-request-id"] == body["error"]["requestId"]


@pytest.mark.asyncio
async def test_500_hides_stack_and_internal_message() -> None:
    app = create_app()

    @app.get("/boom")
    async def boom() -> None:
        raise RuntimeError("secret internal details")

    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/boom")

    assert response.status_code == 500
    serialized = json.dumps(response.json(), ensure_ascii=False)
    assert "secret internal details" not in serialized
    assert "Traceback" not in serialized
    assert response.json()["error"]["code"] == "INTERNAL_ERROR"


@pytest.mark.asyncio
async def test_structured_request_log_omits_body_and_authorization(
    caplog: pytest.LogCaptureFixture,
) -> None:
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    caplog.set_level(logging.INFO, logger="zhuoju.api")

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        await client.post(
            "/v1/search",
            headers={"Authorization": "Bearer secret-key"},
            json={"query": "private poem", "apiKey": "secret-key"},
        )

    logged = "\n".join(record.getMessage() for record in caplog.records)
    assert "secret-key" not in logged
    assert "private poem" not in logged
    assert "Authorization" not in logged
    request_logs = [
        json.loads(record.getMessage())
        for record in caplog.records
        if record.getMessage().startswith("{")
    ]
    assert any(item.get("route") == "/v1/search" for item in request_logs)


@pytest.mark.asyncio
async def test_data_manifest_reports_external_block_without_lying() -> None:
    pack = get_default_material_corpus_repository().get_pack()
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/v1/data/manifest")

    assert response.status_code == 200
    body = response.json()
    assert body["schemaVersion"] == 1
    data = body["data"]
    assert data["available"] is True
    assert data["status"] == "LOCAL_BETA"
    assert data["version"] == pack.version
    assert data["materialRecordCount"] == pack.poetry_record_count
    assert data["verifiedAllusionCount"] == pack.allusion_record_count


@pytest.mark.asyncio
async def test_cors_is_explicitly_whitelisted() -> None:
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        allowed = await client.options(
            "/health",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "GET",
            },
        )
        denied = await client.options(
            "/health",
            headers={
                "Origin": "https://unapproved.example",
                "Access-Control-Request-Method": "GET",
            },
        )

    assert allowed.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "access-control-allow-origin" not in denied.headers
