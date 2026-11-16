from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException

from app.schemas.candidates import CandidateApiRequest, CandidateResponse
from app.schemas.common import ApiSuccess
from app.services.candidate_service import CandidateService
from app.services.llm.base import LlmConfig
from app.services.llm.client import LlmClient

router = APIRouter()
ModelKeyHeader = Annotated[str | None, Header(alias="X-Model-Key")]


def get_candidate_service() -> CandidateService:
    return CandidateService(LlmClient())


@router.post("/assist/candidates", response_model=ApiSuccess[CandidateResponse])
async def candidates(
    request: CandidateApiRequest,
    service: Annotated[CandidateService, Depends(get_candidate_service)],
    api_key: ModelKeyHeader = None,
) -> ApiSuccess[CandidateResponse]:
    if not api_key:
        raise HTTPException(status_code=401, detail="A request-scoped model key is required.")
    config = LlmConfig(
        providerName=request.providerName,
        baseUrl=request.baseUrl,
        model=request.model,
        apiKey=api_key,
    )
    return ApiSuccess(data=await service.generate(request, config))
