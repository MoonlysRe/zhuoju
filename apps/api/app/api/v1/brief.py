from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException

from app.schemas.brief import BriefApiRequest, BriefResponse
from app.schemas.common import ApiSuccess
from app.services.brief_service import BriefService
from app.services.llm.base import LlmConfig
from app.services.llm.client import LlmClient

router = APIRouter()
ModelKeyHeader = Annotated[str | None, Header(alias="X-Model-Key")]


def get_brief_service() -> BriefService:
    return BriefService(LlmClient())


@router.post("/brief", response_model=ApiSuccess[BriefResponse])
async def brief(
    request: BriefApiRequest,
    service: Annotated[BriefService, Depends(get_brief_service)],
    api_key: ModelKeyHeader = None,
) -> ApiSuccess[BriefResponse]:
    if not api_key:
        raise HTTPException(status_code=401, detail="A request-scoped model key is required.")
    config = LlmConfig(
        providerName=request.providerName,
        baseUrl=request.baseUrl,
        model=request.model,
        apiKey=api_key,
    )
    response = await service.parse(request, config)
    return ApiSuccess(data=response)
