from fastapi.testclient import TestClient

from app.main import app


def test_byok_header_is_allowed_for_local_frontend() -> None:
    response = TestClient(app).options(
        "/v1/assist/candidates",
        headers={
            "Origin": "http://127.0.0.1:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-model-key",
        },
    )

    assert response.status_code == 200
    assert "x-model-key" in response.headers["access-control-allow-headers"].lower()
