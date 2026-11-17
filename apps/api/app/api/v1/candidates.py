from typing import Annotated

from fastapi import APIRouter, Depends

from app.schemas.candidates import CandidateApiRequest, CandidateResponse
from app.schemas.common import ApiSuccess
from app.services.candidate_service import CandidateService
from app.services.llm.backend_config import deepseek_config
from app.services.llm.client import LlmClient

router = APIRouter()


def get_candidate_service() -> CandidateService:
    return CandidateService(LlmClient())


@router.post("/assist/candidates", response_model=ApiSuccess[CandidateResponse])
async def candidates(
    request: CandidateApiRequest,
    service: Annotated[CandidateService, Depends(get_candidate_service)],
) -> ApiSuccess[CandidateResponse]:
    return ApiSuccess(data=await service.generate(request, deepseek_config()))
