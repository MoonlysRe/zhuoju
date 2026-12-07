from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.schemas.common import ApiSuccess
from app.schemas.evidence import EvidenceRequest, EvidenceResponse
from app.services.evidence_service import EvidenceService
from app.services.llm.visitor_config import request_deepseek_config

router = APIRouter()


def get_evidence_service() -> EvidenceService:
    return EvidenceService()


@router.post("/evidence", response_model=ApiSuccess[EvidenceResponse])
async def evidence(
    request: EvidenceRequest,
    http_request: Request,
    service: Annotated[EvidenceService, Depends(get_evidence_service)],
) -> ApiSuccess[EvidenceResponse]:
    config = request_deepseek_config(http_request)
    response = await service.search(request, config)
    return ApiSuccess(data=response)
