from fastapi.testclient import TestClient

from app.main import app


def test_frontend_does_not_need_a_model_key_header() -> None:
    response = TestClient(app).options(
        "/v1/assist/candidates",
        headers={
            "Origin": "http://127.0.0.1:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )

    assert response.status_code == 200
    assert "x-model-key" not in response.headers["access-control-allow-headers"].lower()
