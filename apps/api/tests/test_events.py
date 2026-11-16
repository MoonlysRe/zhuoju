from datetime import UTC, datetime, timedelta

import httpx
import pytest
from pydantic import ValidationError

from app.db.session import get_engine
from app.main import create_app
from app.schemas.events import AnalyticsEventIn
from app.services.analytics_service import analytics_cutoff


def test_event_schema_rejects_any_extra_content_or_secret_fields() -> None:
    valid = AnalyticsEventIn(
        eventName="project_created",
        sessionHash="anonymous-session",
        timestamp="2026-11-17T00:00:00Z",
        route="/workspace",
    )
    assert valid.errorCode is None

    with pytest.raises(ValidationError):
        AnalyticsEventIn(
            eventName="project_created",
            sessionHash="anonymous-session",
            timestamp="2026-11-17T00:00:00Z",
            route="/workspace",
            text="private poem",
        )

    with pytest.raises(ValidationError):
        AnalyticsEventIn(
            eventName="search",
            sessionHash="anonymous-session",
            timestamp="2026-11-17T00:00:00Z",
            route="/library",
        )


def test_retention_cutoff_is_thirty_days() -> None:
    now = datetime(2026, 11, 17, tzinfo=UTC)
    assert analytics_cutoff(now) == now - timedelta(days=30)


@pytest.mark.asyncio
async def test_event_endpoint_is_non_blocking_without_database(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    get_engine.cache_clear()
    app = create_app()
    transport = httpx.ASGITransport(app=app)

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/v1/events",
            json={
                "eventName": "project_created",
                "sessionHash": "anonymous-session",
                "timestamp": "2026-11-17T00:00:00Z",
                "route": "/workspace",
            },
        )

    assert response.status_code == 202
    assert response.json()["data"]["accepted"] is False
