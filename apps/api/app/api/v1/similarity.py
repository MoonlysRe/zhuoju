from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from app.schemas.common import ApiSuccess
from app.schemas.similarity import SimilarityRequest, SimilarityResponse
from app.services.similarity_service import SimilarityService, SimilarityUnavailableError

router = APIRouter()


def get_similarity_service() -> SimilarityService:
    return SimilarityService()


@router.post("/similarity", response_model=ApiSuccess[SimilarityResponse])
async def similarity(
    request: SimilarityRequest,
    service: Annotated[SimilarityService, Depends(get_similarity_service)],
) -> ApiSuccess[SimilarityResponse]:
    try:
        response = await service.check(request)
    except SimilarityUnavailableError as error:
        raise HTTPException(status_code=503, detail="Similarity database unavailable.") from error
    return ApiSuccess(data=response)
