from fastapi import APIRouter, HTTPException, Request, Response

from app.config import load_settings
from app.schemas.ai_config import AiConfigResponse, AiConfigUpdate
from app.schemas.common import ApiSuccess
from app.services.llm.backend_config import (
    BackendConfigurationError,
    effective_deepseek_config,
    update_deepseek_config,
)
from app.services.llm.base import LlmConfig
from app.services.llm.visitor_config import COOKIE, DEEPSEEK_URL, DEFAULT_MODEL, SESSION_TTL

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


def visitor_config(config: LlmConfig | None) -> AiConfigResponse:
    return AiConfigResponse(
        baseUrl=DEEPSEEK_URL,
        model=config.model if config else DEFAULT_MODEL,
        configured=config is not None,
        webConfigurable=True,
        visitorManaged=True,
    )


def require_same_origin(request: Request) -> None:
    host = request.headers.get("host")
    if not host or request.headers.get("origin") != f"https://{host}":
        raise HTTPException(403)


@router.get(
    "/assistant/config",
    response_model=ApiSuccess[AiConfigResponse],
    response_model_exclude_none=True,
)
def assistant_config(request: Request) -> ApiSuccess[AiConfigResponse]:
    visitor = request.app.state.visitor_ai
    if visitor is not None:
        return ApiSuccess(data=visitor_config(visitor.get(request.cookies.get(COOKIE, ""))))
    return ApiSuccess(data=public_config())


@router.put(
    "/assistant/config",
    response_model=ApiSuccess[AiConfigResponse],
    response_model_exclude_none=True,
)
def save_assistant_config(
    request: Request, response: Response, body: AiConfigUpdate
) -> ApiSuccess[AiConfigResponse]:
    api_key = body.apiKey.get_secret_value() if body.apiKey else None
    visitor = request.app.state.visitor_ai
    if visitor is not None:
        require_same_origin(request)
        token, config = visitor.put(request.cookies.get(COOKIE, ""), api_key, body.model)
        response.set_cookie(
            COOKIE, token, max_age=SESSION_TTL, path="/", secure=True,
            httponly=True, samesite="strict",
        )
        return ApiSuccess(data=visitor_config(config))
    settings = load_settings()
    if not settings.web_ai_settings_enabled:
        raise BackendConfigurationError(
            "生产环境已禁用未认证的 Web Key 配置，请通过部署平台密钥管理注入。"
        )
    update_deepseek_config(
        api_key=api_key,
        model=body.model,
        settings=settings,
    )
    return ApiSuccess(data=public_config())


@router.delete("/assistant/config", response_model=ApiSuccess[AiConfigResponse])
def clear_visitor_config(request: Request, response: Response) -> ApiSuccess[AiConfigResponse]:
    visitor = request.app.state.visitor_ai
    if visitor is None:
        raise HTTPException(404)
    require_same_origin(request)
    visitor.delete(request.cookies.get(COOKIE, ""))
    response.delete_cookie(COOKIE, path="/", secure=True, httponly=True, samesite="strict")
    return ApiSuccess(data=visitor_config(None))
