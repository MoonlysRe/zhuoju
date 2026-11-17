from fastapi import APIRouter

from app.config import load_settings
from app.schemas.ai_config import AiConfigResponse, AiConfigUpdate
from app.schemas.common import ApiSuccess
from app.services.llm.backend_config import (
    BackendConfigurationError,
    effective_deepseek_config,
    update_deepseek_config,
)

router = APIRouter()


def public_config() -> AiConfigResponse:
    settings = load_settings()
    config = effective_deepseek_config(settings=settings)
    return AiConfigResponse(
        baseUrl=settings.deepseek_base_url,
        model=config.model if config else settings.deepseek_model,
        configured=config is not None,
        webConfigurable=settings.web_ai_settings_enabled,
    )


@router.get("/assistant/config", response_model=ApiSuccess[AiConfigResponse])
def assistant_config() -> ApiSuccess[AiConfigResponse]:
    return ApiSuccess(data=public_config())


@router.put("/assistant/config", response_model=ApiSuccess[AiConfigResponse])
def save_assistant_config(request: AiConfigUpdate) -> ApiSuccess[AiConfigResponse]:
    settings = load_settings()
    if not settings.web_ai_settings_enabled:
        raise BackendConfigurationError(
            "生产环境已禁用未认证的 Web Key 配置，请通过部署平台密钥管理注入。"
        )
    update_deepseek_config(
        api_key=request.apiKey.get_secret_value() if request.apiKey else None,
        model=request.model,
        settings=settings,
    )
    return ApiSuccess(data=public_config())
