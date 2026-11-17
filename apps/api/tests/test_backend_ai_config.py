import pytest
from fastapi.testclient import TestClient

from app.config import load_settings
from app.main import create_app
from app.services.llm import backend_config as backend_config_module
from app.services.llm.backend_config import BackendConfigurationError, deepseek_config


@pytest.fixture(autouse=True)
def reset_runtime_config(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(backend_config_module, "_runtime_config", None)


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
        "webConfigurable": True,
    }
    assert "server-secret" not in response.text


def test_web_settings_can_set_and_change_runtime_deepseek_config(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)
    client = TestClient(create_app())

    saved = client.put(
        "/v1/assistant/config",
        json={"apiKey": "web-secret", "model": "deepseek-flash"},
    )
    changed = client.put(
        "/v1/assistant/config",
        json={"apiKey": None, "model": "deepseek-v4-pro"},
    )
    current = client.get("/v1/assistant/config")

    assert saved.status_code == 200
    assert changed.status_code == 200
    assert current.json()["data"]["configured"] is True
    assert current.json()["data"]["model"] == "deepseek-v4-pro"
    assert "web-secret" not in saved.text + changed.text + current.text
    config = deepseek_config()
    assert config.apiKey.get_secret_value() == "web-secret"
    assert config.model == "deepseek-v4-pro"


def test_production_disables_unauthenticated_web_key_configuration(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("ZHUOJU_ENV", "production")
    monkeypatch.delenv("ZHUOJU_ALLOW_WEB_AI_SETTINGS", raising=False)
    client = TestClient(create_app())

    response = client.put(
        "/v1/assistant/config",
        json={"apiKey": "web-secret", "model": "deepseek-flash"},
    )

    assert response.status_code == 503
    assert "生产环境" in response.json()["error"]["message"]
