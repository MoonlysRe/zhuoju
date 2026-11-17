from typing import Annotated

from fastapi import APIRouter, Depends

from app.schemas.brief import BriefApiRequest, BriefResponse
from app.schemas.common import ApiSuccess
from app.services.brief_service import BriefService
from app.services.llm.backend_config import deepseek_config
from app.services.llm.client import LlmClient

router = APIRouter()


def get_brief_service() -> BriefService:
    return BriefService(LlmClient())


@router.post("/brief", response_model=ApiSuccess[BriefResponse])
async def brief(
    request: BriefApiRequest,
    service: Annotated[BriefService, Depends(get_brief_service)],
) -> ApiSuccess[BriefResponse]:
    response = await service.parse(request, deepseek_config())
    return ApiSuccess(data=response)
