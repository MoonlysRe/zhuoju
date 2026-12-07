from unittest.mock import AsyncMock

from fastapi.testclient import TestClient

from app.api.v1.brief import get_brief_service
from app.main import create_app
from app.services.llm.base import LlmRequestError

ORIGIN = "https://zhuoju.example"
CONFIG = "/v1/assistant/config"


def test_visitor_keys_are_isolated_and_never_fall_back_to_owner(monkeypatch):
    monkeypatch.setenv("ZHUOJU_VISITOR_AI", "true")
    monkeypatch.setenv("DEEPSEEK_API_KEY", "sk-owner-secret")
    monkeypatch.setenv("DEEPSEEK_BASE_URL", "https://example.com")
    app = create_app()
    service = AsyncMock()
    service.parse.side_effect = LlmRequestError("fixture")
    app.dependency_overrides[get_brief_service] = lambda: service
    alice = TestClient(app, base_url=ORIGIN)
    bob = TestClient(app, base_url=ORIGIN)
    headers = {"origin": ORIGIN}
    brief = {"input": "江边晚雨"}

    assert alice.get(CONFIG).json()["data"]["visitorManaged"] is True
    assert alice.post("/v1/brief", json=brief).status_code == 503
    for client, key in [(alice, "sk-alice"), (bob, "sk-bob")]:
        saved = client.put(CONFIG, headers=headers, json={"apiKey": key, "model": "deepseek-flash"})
        assert saved.status_code == 200
        assert saved.json()["data"]["baseUrl"] == "https://api.deepseek.com"
        assert key not in saved.text
        assert all(flag in saved.headers["set-cookie"] for flag in ("Secure", "HttpOnly", "SameSite=strict"))
        assert saved.headers["cache-control"] == "no-store"
        assert client.post("/v1/brief", json=brief).status_code == 502

    assert [call.args[1].apiKey.get_secret_value() for call in service.parse.await_args_list] == [
        "sk-alice", "sk-bob"
    ]
    assert alice.put(CONFIG, headers={"origin": "https://elsewhere.example"},
                     json={"apiKey": "sk-replace", "model": "deepseek-flash"}).status_code == 403
    assert alice.delete(CONFIG, headers=headers).status_code == 200
    assert alice.post("/v1/brief", json=brief).status_code == 503
    assert bob.get(CONFIG).json()["data"]["configured"] is True


def test_visitor_configuration_expires_on_the_server(monkeypatch):
    from app.services.llm import visitor_config

    monkeypatch.setenv("ZHUOJU_VISITOR_AI", "true")
    monkeypatch.setattr(visitor_config, "monotonic", lambda: 10.0)
    client = TestClient(create_app(), base_url=ORIGIN)
    saved = client.put(CONFIG, headers={"origin": ORIGIN},
                       json={"apiKey": "sk-temporary", "model": "deepseek-flash"})
    assert saved.status_code == 200
    assert client.get(CONFIG).json()["data"]["configured"] is True
    monkeypatch.setattr(visitor_config, "monotonic", lambda: 10 + visitor_config.SESSION_TTL)
    assert client.get(CONFIG).json()["data"]["configured"] is False
