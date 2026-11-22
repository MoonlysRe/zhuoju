from fastapi.testclient import TestClient

from app.main import create_app


def test_events_endpoint_is_not_exposed_after_telemetry_descope() -> None:
    client = TestClient(create_app())

    response = client.post(
        "/v1/events",
        json={
            "eventName": "project_created",
            "sessionHash": "test-session",
            "timestamp": "2026-11-22T00:00:00Z",
            "route": "/",
        },
    )

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"
