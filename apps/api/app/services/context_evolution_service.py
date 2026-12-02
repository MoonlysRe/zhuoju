from __future__ import annotations

from pathlib import Path
from typing import Protocol

from pydantic import ValidationError

from app.schemas.context_evolution import (
    ContextEvolutionPayload,
    ContextEvolutionRequest,
    ContextEvolutionResponse,
)
from app.services.llm.base import LlmConfig, ModelOutputInvalid

PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "context_evolve.md"


class JsonLlmClient(Protocol):
    async def complete_json(
        self,
        config: LlmConfig | None,
        *,
        messages: list[dict[str, str]],
        schema: type[ContextEvolutionPayload],
        timeout: float = 90.0,
    ) -> dict[str, object]: ...


class ContextEvolutionService:
    def __init__(self, llm: JsonLlmClient) -> None:
        self.llm = llm
        self.system_prompt = PROMPT_PATH.read_text(encoding="utf-8")

    async def evolve(
        self,
        request: ContextEvolutionRequest,
        config: LlmConfig | None = None,
    ) -> ContextEvolutionResponse:
        try:
            output = await self.llm.complete_json(
                config,
                messages=[
                    {"role": "system", "content": self.system_prompt},
                    {"role": "user", "content": request.model_dump_json()},
                ],
                schema=ContextEvolutionPayload,
            )
            payload = ContextEvolutionPayload.model_validate(output)
        except ValidationError as error:
            raise ModelOutputInvalid("Context evolution output was invalid.") from error

        returned_targets = {
            target
            for target in ("directions", "questions", "skeleton")
            if getattr(payload, target) is not None
        }
        if returned_targets != set(request.targets):
            raise ModelOutputInvalid("Context evolution returned the wrong targets.")

        return ContextEvolutionResponse(
            requestId=request.requestId,
            revision=request.contextRevision + 1,
            appliedTargets=[*request.targets],
            directions=payload.directions,
            questions=payload.questions,
            skeleton=payload.skeleton,
        )
