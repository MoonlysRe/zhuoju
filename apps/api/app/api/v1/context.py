from typing import Annotated

from fastapi import APIRouter, Depends

from app.schemas.common import ApiSuccess
from app.schemas.context_evolution import (
    ContextEvolutionRequest,
    ContextEvolutionResponse,
)
from app.services.context_evolution_service import ContextEvolutionService
from app.services.llm.backend_config import deepseek_config
from app.services.llm.client import LlmClient

router = APIRouter()


def get_context_evolution_service() -> ContextEvolutionService:
    return ContextEvolutionService(LlmClient())


@router.post(
    "/context/evolve",
    response_model=ApiSuccess[ContextEvolutionResponse],
)
async def evolve_context(
    request: ContextEvolutionRequest,
    service: Annotated[
        ContextEvolutionService,
        Depends(get_context_evolution_service),
    ],
) -> ApiSuccess[ContextEvolutionResponse]:
    return ApiSuccess(data=await service.evolve(request, deepseek_config()))
