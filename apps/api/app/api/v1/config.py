from fastapi import APIRouter

from app.config import load_settings
from app.schemas.ai_config import AiConfigResponse
from app.schemas.common import ApiSuccess

router = APIRouter()


@router.get("/assistant/config", response_model=ApiSuccess[AiConfigResponse])
def assistant_config() -> ApiSuccess[AiConfigResponse]:
    settings = load_settings()
    return ApiSuccess(
        data=AiConfigResponse(
            baseUrl=settings.deepseek_base_url,
            model=settings.deepseek_model,
            configured=settings.deepseek_configured,
        )
    )
