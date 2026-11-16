from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from app.schemas.common import ApiSuccess
from app.schemas.search import SearchRequest, SearchResponse
from app.services.search import SearchService, SearchUnavailableError

router = APIRouter()


def get_search_service() -> SearchService:
    return SearchService()


@router.post("/search", response_model=ApiSuccess[SearchResponse])
async def search(
    request: SearchRequest,
    service: Annotated[SearchService, Depends(get_search_service)],
) -> ApiSuccess[SearchResponse]:
    try:
        response = await service.search(request)
    except SearchUnavailableError as error:
        raise HTTPException(
            status_code=503,
            detail="Public retrieval database is unavailable.",
        ) from error
    return ApiSuccess(data=response)
