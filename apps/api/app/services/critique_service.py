from __future__ import annotations

from pathlib import Path
from typing import Protocol

from pydantic import ValidationError

from app.schemas.critique import CritiqueRequest, CritiqueResponse
from app.services.llm.base import LlmConfig, ModelOutputInvalid

PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "critique.md"


class JsonLlmClient(Protocol):
    async def complete_json(
        self,
        config: LlmConfig | None,
        *,
        messages: list[dict[str, str]],
        schema: type[CritiqueResponse],
        timeout: float = 90.0,
    ) -> dict[str, object]: ...


class CritiqueService:
    def __init__(self, llm: JsonLlmClient) -> None:
        self.llm = llm
        self.system_prompt = PROMPT_PATH.read_text(encoding="utf-8")

    async def critique(
        self,
        request: CritiqueRequest,
        config: LlmConfig | None = None,
    ) -> CritiqueResponse:
        try:
            output = await self.llm.complete_json(
                config,
                messages=[
                    {"role": "system", "content": self.system_prompt},
                    {"role": "user", "content": request.model_dump_json()},
                ],
                schema=CritiqueResponse,
            )
            return CritiqueResponse.model_validate(output)
        except ValidationError as error:
            raise ModelOutputInvalid("Critique model output was invalid.") from error
