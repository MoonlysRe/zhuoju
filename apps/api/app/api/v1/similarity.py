from typing import Annotated

from fastapi import APIRouter, Depends

from app.schemas.common import ApiSuccess
from app.schemas.similarity import SimilarityRequest, SimilarityResponse
from app.services.similarity_service import SimilarityService

router = APIRouter()


def get_similarity_service() -> SimilarityService:
    return SimilarityService()


@router.post("/similarity", response_model=ApiSuccess[SimilarityResponse])
async def similarity(
    request: SimilarityRequest,
    service: Annotated[SimilarityService, Depends(get_similarity_service)],
) -> ApiSuccess[SimilarityResponse]:
    response = await service.check(request)
    return ApiSuccess(data=response)
