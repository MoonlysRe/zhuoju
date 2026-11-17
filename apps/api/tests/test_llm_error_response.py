from fastapi.testclient import TestClient

from app.api.v1.candidates import get_candidate_service
from app.main import app
from app.services.llm.base import LlmRequestError


class FailingCandidateService:
    async def generate(self, request: object, config: object) -> object:
        raise LlmRequestError("模型供应商拒绝了请求（400）。请检查模型名称。")


def test_provider_error_returns_safe_actionable_response() -> None:
    app.dependency_overrides[get_candidate_service] = lambda: FailingCandidateService()
    try:
        response = TestClient(app).post(
            "/v1/assist/candidates",
            headers={"X-Model-Key": "temporary"},
            json={
                "level": "line",
                "form": "qijue",
                "lineIndex": 0,
                "currentText": "",
                "providerName": "deepseek",
                "baseUrl": "https://api.deepseek.com",
                "model": "deepseek-flash",
            },
        )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 502
    body = response.json()
    assert body["error"]["code"] == "MODEL_PROVIDER_ERROR"
    assert "模型名称" in body["error"]["message"]
    assert "temporary" not in response.text
