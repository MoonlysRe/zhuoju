from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException

from app.schemas.common import ApiSuccess
from app.schemas.evidence import EvidenceRequest, EvidenceResponse
from app.services.evidence_service import EvidenceService
from app.services.search_providers.base import SearchProviderError

router = APIRouter()
SearchKeyHeader = Annotated[str | None, Header(alias="X-Search-Key")]


def get_evidence_service() -> EvidenceService:
    return EvidenceService()


@router.post("/evidence", response_model=ApiSuccess[EvidenceResponse])
async def evidence(
    request: EvidenceRequest,
    service: Annotated[EvidenceService, Depends(get_evidence_service)],
    api_key: SearchKeyHeader = None,
) -> ApiSuccess[EvidenceResponse]:
    if not api_key:
        raise HTTPException(status_code=401, detail="A request-scoped search key is required.")
    try:
        response = await service.search(request, api_key=api_key)
    except SearchProviderError as error:
        raise HTTPException(status_code=502, detail="Search provider unavailable.") from error
    return ApiSuccess(data=response)
