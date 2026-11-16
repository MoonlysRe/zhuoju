from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException

from app.schemas.common import ApiSuccess
from app.schemas.critique import CritiqueApiRequest, CritiqueResponse
from app.services.critique_service import CritiqueService
from app.services.llm.base import LlmConfig
from app.services.llm.client import LlmClient

router = APIRouter()
ModelKeyHeader = Annotated[str | None, Header(alias="X-Model-Key")]


def get_critique_service() -> CritiqueService:
    return CritiqueService(LlmClient())


@router.post("/assist/critique", response_model=ApiSuccess[CritiqueResponse])
async def critique(
    request: CritiqueApiRequest,
    service: Annotated[CritiqueService, Depends(get_critique_service)],
    api_key: ModelKeyHeader = None,
) -> ApiSuccess[CritiqueResponse]:
    if not api_key:
        raise HTTPException(status_code=401, detail="A request-scoped model key is required.")
    config = LlmConfig(
        providerName=request.providerName,
        baseUrl=request.baseUrl,
        model=request.model,
        apiKey=api_key,
    )
    return ApiSuccess(data=await service.critique(request, config))
