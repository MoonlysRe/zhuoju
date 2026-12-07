from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.schemas.common import ApiSuccess
from app.schemas.drafts import DraftApiRequest, DraftResponse
from app.services.draft_service import DraftService
from app.services.llm.client import LlmClient
from app.services.llm.visitor_config import request_deepseek_config

router = APIRouter()


def get_draft_service() -> DraftService:
    return DraftService(LlmClient())


@router.post("/assist/drafts", response_model=ApiSuccess[DraftResponse])
async def drafts(
    request: DraftApiRequest,
    http_request: Request,
    service: Annotated[DraftService, Depends(get_draft_service)],
) -> ApiSuccess[DraftResponse]:
    config = request_deepseek_config(http_request)
    return ApiSuccess(data=await service.generate(request, config))
