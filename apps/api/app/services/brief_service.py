from __future__ import annotations

import re
from pathlib import Path
from typing import Protocol

from pydantic import ValidationError

from app.schemas.brief import BriefRequest, BriefResponse
from app.services.llm.base import LlmConfig, ModelOutputInvalid

PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "brief_parse.md"
MUST_INCLUDE_LABEL = re.compile(r"(?:必须包含|要有|须有)\s*[:：]")
FORBIDDEN_LABEL = re.compile(r"(?:禁用|不要出现|不得出现)\s*[:：]")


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
            response = BriefResponse.model_validate(output)
            return self._separate_unrequested_constraints(request.input, response)
        except ValidationError as error:
            raise ModelOutputInvalid("Brief model output was invalid.") from error

    @staticmethod
    def _separate_unrequested_constraints(
        raw_input: str,
        response: BriefResponse,
    ) -> BriefResponse:
        notes = [response.brief.notes.strip()]
        updates: dict[str, object] = {}

        if response.brief.mustInclude and not MUST_INCLUDE_LABEL.search(raw_input):
            updates["mustInclude"] = []
            notes.append(
                "创作要求：" + "；".join(response.brief.mustInclude)
            )
        if response.brief.forbidden and not FORBIDDEN_LABEL.search(raw_input):
            updates["forbidden"] = []
            notes.append(
                "表达禁忌：" + "；".join(response.brief.forbidden)
            )

        if not updates:
            return response

        brief = response.brief.model_copy(
            update={
                **updates,
                "notes": "\n".join(note for note in notes if note),
            }
        )
        return response.model_copy(update={"brief": brief})
