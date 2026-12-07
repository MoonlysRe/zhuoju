from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.schemas.common import ApiSuccess
from app.schemas.context_evolution import (
    ContextEvolutionRequest,
    ContextEvolutionResponse,
)
from app.services.context_evolution_service import ContextEvolutionService
from app.services.llm.client import LlmClient
from app.services.llm.visitor_config import request_deepseek_config

router = APIRouter()


def get_context_evolution_service() -> ContextEvolutionService:
    return ContextEvolutionService(LlmClient())


@router.post(
    "/context/evolve",
    response_model=ApiSuccess[ContextEvolutionResponse],
)
async def evolve_context(
    request: ContextEvolutionRequest,
    http_request: Request,
    service: Annotated[
        ContextEvolutionService,
        Depends(get_context_evolution_service),
    ],
) -> ApiSuccess[ContextEvolutionResponse]:
    config = request_deepseek_config(http_request)
    return ApiSuccess(data=await service.evolve(request, config))
