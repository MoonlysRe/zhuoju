from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.schemas.brief import BriefApiRequest, BriefResponse
from app.schemas.common import ApiSuccess
from app.services.brief_service import BriefService
from app.services.llm.client import LlmClient
from app.services.llm.visitor_config import request_deepseek_config

router = APIRouter()


def get_brief_service() -> BriefService:
    return BriefService(LlmClient())


@router.post("/brief", response_model=ApiSuccess[BriefResponse])
async def brief(
    request: BriefApiRequest,
    http_request: Request,
    service: Annotated[BriefService, Depends(get_brief_service)],
) -> ApiSuccess[BriefResponse]:
    config = request_deepseek_config(http_request)
    response = await service.parse(request, config)
    return ApiSuccess(data=response)
