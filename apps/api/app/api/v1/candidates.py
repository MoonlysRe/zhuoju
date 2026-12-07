from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.schemas.candidates import CandidateApiRequest, CandidateResponse
from app.schemas.common import ApiSuccess
from app.services.candidate_service import CandidateService
from app.services.llm.client import LlmClient
from app.services.llm.visitor_config import request_deepseek_config

router = APIRouter()


def get_candidate_service() -> CandidateService:
    return CandidateService(LlmClient())


@router.post("/assist/candidates", response_model=ApiSuccess[CandidateResponse])
async def candidates(
    request: CandidateApiRequest,
    http_request: Request,
    service: Annotated[CandidateService, Depends(get_candidate_service)],
) -> ApiSuccess[CandidateResponse]:
    config = request_deepseek_config(http_request)
    return ApiSuccess(data=await service.generate(request, config))
