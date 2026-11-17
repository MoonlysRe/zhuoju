from typing import Annotated

from fastapi import APIRouter, Depends

from app.schemas.common import ApiSuccess
from app.schemas.drafts import DraftApiRequest, DraftResponse
from app.services.draft_service import DraftService
from app.services.llm.backend_config import deepseek_config
from app.services.llm.client import LlmClient

router = APIRouter()


def get_draft_service() -> DraftService:
    return DraftService(LlmClient())


@router.post("/assist/drafts", response_model=ApiSuccess[DraftResponse])
async def drafts(
    request: DraftApiRequest,
    service: Annotated[DraftService, Depends(get_draft_service)],
) -> ApiSuccess[DraftResponse]:
    return ApiSuccess(data=await service.generate(request, deepseek_config()))
