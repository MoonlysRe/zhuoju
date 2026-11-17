import pytest
from fastapi.testclient import TestClient

from app.config import load_settings
from app.main import create_app
from app.services.llm.backend_config import BackendConfigurationError, deepseek_config


def test_deepseek_defaults_are_backend_owned(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DEEPSEEK_API_KEY", "server-secret")
    monkeypatch.delenv("DEEPSEEK_BASE_URL", raising=False)
    monkeypatch.delenv("DEEPSEEK_MODEL", raising=False)

    settings = load_settings()
    config = deepseek_config(settings=settings)

    assert settings.deepseek_configured is True
    assert config.providerName == "deepseek"
    assert config.baseUrl == "https://api.deepseek.com"
    assert config.model == "deepseek-flash"
    assert config.apiKey.get_secret_value() == "server-secret"


def test_missing_backend_key_has_configuration_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)

    with pytest.raises(BackendConfigurationError):
        deepseek_config(settings=load_settings())


def test_public_config_reports_deepseek_without_key(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DEEPSEEK_API_KEY", "server-secret")
    monkeypatch.setenv("DEEPSEEK_MODEL", "deepseek-flash")

    response = TestClient(create_app()).get("/v1/assistant/config")

    assert response.status_code == 200
    assert response.json()["data"] == {
        "provider": "deepseek",
        "baseUrl": "https://api.deepseek.com",
        "model": "deepseek-flash",
        "configured": True,
        "searchMode": "web_search",
    }
    assert "server-secret" not in response.text
