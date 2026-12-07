from secrets import token_urlsafe
from threading import Lock
from time import monotonic

from fastapi import HTTPException, Request

from app.services.llm.backend_config import BackendConfigurationError, deepseek_config
from app.services.llm.base import LlmConfig

COOKIE = "__Host-zhuoju-ai"
SESSION_TTL = 2 * 60 * 60
DEEPSEEK_URL = "https://api.deepseek.com"
DEFAULT_MODEL = "deepseek-flash"
MODELS = {DEFAULT_MODEL, "deepseek-v4-pro"}
MAX_SESSIONS = 256


class VisitorAiConfigs:
    def __init__(self) -> None:
        self._sessions: dict[str, tuple[float, LlmConfig]] = {}
        self._lock = Lock()

    def _expire(self, now: float) -> None:
        for token, (deadline, _) in list(self._sessions.items()):
            if now >= deadline:
                del self._sessions[token]

    def expire(self) -> None:
        with self._lock:
            self._expire(monotonic())

    def get(self, token: str) -> LlmConfig | None:
        with self._lock:
            self._expire(monotonic())
            session = self._sessions.get(token)
            return session[1] if session else None

    def put(self, token: str, api_key: str | None, model: str) -> tuple[str, LlmConfig]:
        with self._lock:
            now = monotonic()
            self._expire(now)
            existing = self._sessions.get(token)
            key = (api_key or "").strip()
            if not key and existing:
                key = existing[1].apiKey.get_secret_value()
            if not key:
                raise BackendConfigurationError("请先填写你自己的 DeepSeek API Key。")
            if model not in MODELS:
                raise HTTPException(422, "不支持该模型。")
            if not existing and len(self._sessions) >= MAX_SESSIONS:
                raise HTTPException(429, "当前试用人数已达上限。")
            config = LlmConfig(providerName="deepseek", baseUrl=DEEPSEEK_URL, model=model, apiKey=key)
            new_token = token_urlsafe(32)
            self._sessions.pop(token, None)
            self._sessions[new_token] = (now + SESSION_TTL, config)
            return new_token, config

    def delete(self, token: str) -> None:
        with self._lock:
            self._sessions.pop(token, None)


def request_deepseek_config(request: Request) -> LlmConfig:
    visitor = request.app.state.visitor_ai
    if visitor is None:
        return deepseek_config()
    config = visitor.get(request.cookies.get(COOKIE, ""))
    if config is None:
        raise BackendConfigurationError("请在设置页填写你自己的 DeepSeek API Key。")
    return config
