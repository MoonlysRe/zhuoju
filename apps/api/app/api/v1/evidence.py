from typing import Annotated

from fastapi import APIRouter, Depends

from app.schemas.common import ApiSuccess
from app.schemas.evidence import EvidenceRequest, EvidenceResponse
from app.services.evidence_service import EvidenceService
from app.services.llm.backend_config import deepseek_config

router = APIRouter()


def get_evidence_service() -> EvidenceService:
    return EvidenceService()


@router.post("/evidence", response_model=ApiSuccess[EvidenceResponse])
async def evidence(
    request: EvidenceRequest,
    service: Annotated[EvidenceService, Depends(get_evidence_service)],
) -> ApiSuccess[EvidenceResponse]:
    response = await service.search(request, deepseek_config())
    return ApiSuccess(data=response)
