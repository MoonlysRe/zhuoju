from __future__ import annotations

from app.config import Settings, load_settings
from app.services.llm.base import LlmConfig


class BackendConfigurationError(RuntimeError):
    pass


def deepseek_config(*, settings: Settings | None = None) -> LlmConfig:
    resolved = settings or load_settings()
    if not resolved.deepseek_api_key:
        raise BackendConfigurationError(
            "后台尚未配置 DEEPSEEK_API_KEY。请由服务管理员在环境变量或密钥管理服务中配置。"
        )
    return LlmConfig(
        providerName="deepseek",
        baseUrl=resolved.deepseek_base_url,
        model=resolved.deepseek_model,
        apiKey=resolved.deepseek_api_key,
    )
