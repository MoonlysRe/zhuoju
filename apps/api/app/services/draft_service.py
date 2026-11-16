from __future__ import annotations

from pathlib import Path
from typing import Protocol

from pydantic import ValidationError

from app.schemas.drafts import DraftLock, DraftRequest, DraftResponse
from app.services.llm.base import LlmConfig, ModelOutputInvalid

PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "drafts.md"
FORM_LAYOUTS = {
    "wujue": (4, 5),
    "qijue": (4, 7),
    "wulv": (8, 5),
    "qilv": (8, 7),
}


class JsonLlmClient(Protocol):
    async def complete_json(
        self,
        config: LlmConfig | None,
        *,
        messages: list[dict[str, str]],
        schema: type[DraftResponse],
        timeout: float = 90.0,
    ) -> dict[str, object]: ...


class DraftService:
    def __init__(self, llm: JsonLlmClient) -> None:
        self.llm = llm
        self.system_prompt = PROMPT_PATH.read_text(encoding="utf-8")

    async def generate(
        self,
        request: DraftRequest,
        config: LlmConfig | None = None,
    ) -> DraftResponse:
        try:
            output = await self.llm.complete_json(
                config,
                messages=[
                    {"role": "system", "content": self.system_prompt},
                    {"role": "user", "content": request.model_dump_json()},
                ],
                schema=DraftResponse,
            )
            response = DraftResponse.model_validate(output)
        except ValidationError as error:
            raise ModelOutputInvalid("Draft model output was invalid.") from error

        line_count, line_length = FORM_LAYOUTS[request.form]
        for variant in response.variants:
            if len(variant.lines) != line_count or any(
                len(line) != line_length for line in variant.lines
            ):
                raise ModelOutputInvalid("Draft variant has an invalid form layout.")
            joined = "\n".join(variant.lines)
            if any(word in joined for word in request.forbidden):
                raise ModelOutputInvalid("Draft variant includes a forbidden word.")
            if any(word not in joined for word in request.mustInclude):
                raise ModelOutputInvalid("Draft variant is missing a required word.")
            for lock in request.locks:
                lock = DraftLock.model_validate(lock)
                current = (
                    request.currentLines[lock.lineIndex]
                    if lock.lineIndex < len(request.currentLines)
                    else ""
                )
                candidate_line = variant.lines[lock.lineIndex]
                if current[lock.start : lock.end] != candidate_line[lock.start : lock.end]:
                    raise ModelOutputInvalid("Draft variant modifies locked content.")
        return response
