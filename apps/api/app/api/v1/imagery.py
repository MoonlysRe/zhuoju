from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.schemas.common import ApiSuccess
from app.schemas.imagery import ImageryRequest, ImageryResponse
from app.services.imagery_service import ImageryService
from app.services.llm.backend_config import BackendConfigurationError
from app.services.llm.client import LlmClient
from app.services.llm.visitor_config import request_deepseek_config

router = APIRouter()


def get_imagery_service() -> ImageryService:
    return ImageryService(llm=LlmClient())


@router.post("/imagery", response_model=ApiSuccess[ImageryResponse])
async def imagery(
    request: ImageryRequest,
    http_request: Request,
    service: Annotated[ImageryService, Depends(get_imagery_service)],
) -> ApiSuccess[ImageryResponse]:
    config = None
    if request.useAi:
        # AI is an optional second pass here: without a key the local result is
        # still useful, so a missing configuration is not an error.
        try:
            config = request_deepseek_config(http_request)
        except BackendConfigurationError:
            config = None
    return ApiSuccess(data=await service.check(request, config))
