from __future__ import annotations

from pathlib import Path
from typing import Protocol

from pydantic import ValidationError

from app.schemas.brief import BriefRequest, BriefResponse
from app.services.llm.base import LlmConfig, ModelOutputInvalid

PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "brief_parse.md"


class JsonLlmClient(Protocol):
    async def complete_json(
        self,
        config: LlmConfig | None,
        *,
        messages: list[dict[str, str]],
        schema: type[BriefResponse],
        timeout: float = 90.0,
    ) -> dict[str, object]: ...


class BriefService:
    def __init__(self, llm: JsonLlmClient) -> None:
        self.llm = llm
        self.system_prompt = PROMPT_PATH.read_text(encoding="utf-8")

    async def parse(
        self,
        request: BriefRequest,
        config: LlmConfig | None = None,
    ) -> BriefResponse:
        try:
            output = await self.llm.complete_json(
                config,
                messages=[
                    {"role": "system", "content": self.system_prompt},
                    {
                        "role": "user",
                        "content": (
                            f"用户输入：{request.input}\n"
                            f"用户建议诗体：{request.suggestedForm or '未指定'}"
                        ),
                    },
                ],
                schema=BriefResponse,
            )
            return BriefResponse.model_validate(output)
        except ValidationError as error:
            raise ModelOutputInvalid("Brief model output was invalid.") from error
