from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.schemas.common import ApiSuccess
from app.schemas.critique import CritiqueApiRequest, CritiqueResponse
from app.services.critique_service import CritiqueService
from app.services.llm.client import LlmClient
from app.services.llm.visitor_config import request_deepseek_config

router = APIRouter()


def get_critique_service() -> CritiqueService:
    return CritiqueService(LlmClient())


@router.post("/assist/critique", response_model=ApiSuccess[CritiqueResponse])
async def critique(
    request: CritiqueApiRequest,
    http_request: Request,
    service: Annotated[CritiqueService, Depends(get_critique_service)],
) -> ApiSuccess[CritiqueResponse]:
    config = request_deepseek_config(http_request)
    return ApiSuccess(data=await service.critique(request, config))
