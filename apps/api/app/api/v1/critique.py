from typing import Annotated

from fastapi import APIRouter, Depends

from app.schemas.common import ApiSuccess
from app.schemas.critique import CritiqueApiRequest, CritiqueResponse
from app.services.critique_service import CritiqueService
from app.services.llm.backend_config import deepseek_config
from app.services.llm.client import LlmClient

router = APIRouter()


def get_critique_service() -> CritiqueService:
    return CritiqueService(LlmClient())


@router.post("/assist/critique", response_model=ApiSuccess[CritiqueResponse])
async def critique(
    request: CritiqueApiRequest,
    service: Annotated[CritiqueService, Depends(get_critique_service)],
) -> ApiSuccess[CritiqueResponse]:
    return ApiSuccess(data=await service.critique(request, deepseek_config()))
