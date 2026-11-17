from __future__ import annotations

from threading import RLock

from app.config import Settings, load_settings
from app.services.llm.base import LlmConfig

_runtime_config: LlmConfig | None = None
_config_lock = RLock()


class BackendConfigurationError(RuntimeError):
    pass


def deepseek_config(*, settings: Settings | None = None) -> LlmConfig:
    with _config_lock:
        if _runtime_config is not None:
            return _runtime_config
        resolved = settings or load_settings()
        if not resolved.deepseek_api_key:
            raise BackendConfigurationError(
                "DeepSeek 尚未配置。请在 Web 设置页填写 API Key 并保存。"
            )
        return LlmConfig(
            providerName="deepseek",
            baseUrl=resolved.deepseek_base_url,
            model=resolved.deepseek_model,
            apiKey=resolved.deepseek_api_key,
        )


def effective_deepseek_config(*, settings: Settings | None = None) -> LlmConfig | None:
    with _config_lock:
        if _runtime_config is not None:
            return _runtime_config
        resolved = settings or load_settings()
        if not resolved.deepseek_api_key:
            return None
        return LlmConfig(
            providerName="deepseek",
            baseUrl=resolved.deepseek_base_url,
            model=resolved.deepseek_model,
            apiKey=resolved.deepseek_api_key,
        )


def update_deepseek_config(
    *,
    api_key: str | None,
    model: str,
    settings: Settings | None = None,
) -> LlmConfig:
    global _runtime_config
    resolved = settings or load_settings()
    with _config_lock:
        existing = effective_deepseek_config(settings=resolved)
        key = (api_key or "").strip()
        if not key and existing:
            key = existing.apiKey.get_secret_value()
        if not key:
            raise BackendConfigurationError("首次配置必须填写 DeepSeek API Key。")
        _runtime_config = LlmConfig(
            providerName="deepseek",
            baseUrl=resolved.deepseek_base_url,
            model=model.strip(),
            apiKey=key,
        )
        return _runtime_config
