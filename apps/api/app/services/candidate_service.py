from __future__ import annotations

from pathlib import Path
from typing import Protocol

from pydantic import ValidationError

from app.schemas.candidates import CandidateRequest, CandidateResponse
from app.services.llm.base import LlmConfig, ModelOutputInvalid

PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "candidates.md"
FORM_LINE_LENGTH = {
    "wujue": 5,
    "qijue": 7,
    "wulv": 5,
    "qilv": 7,
}


class JsonLlmClient(Protocol):
    async def complete_json(
        self,
        config: LlmConfig | None,
        *,
        messages: list[dict[str, str]],
        schema: type[CandidateResponse],
        timeout: float = 90.0,
    ) -> dict[str, object]: ...


class CandidateService:
    def __init__(self, llm: JsonLlmClient) -> None:
        self.llm = llm
        self.system_prompt = PROMPT_PATH.read_text(encoding="utf-8")

    async def generate(
        self,
        request: CandidateRequest,
        config: LlmConfig | None = None,
    ) -> CandidateResponse:
        try:
            output = await self.llm.complete_json(
                config,
                messages=[
                    {"role": "system", "content": self.system_prompt},
                    {"role": "user", "content": request.model_dump_json()},
                ],
                schema=CandidateResponse,
            )
            response = CandidateResponse.model_validate(output)
        except ValidationError as error:
            raise ModelOutputInvalid("Candidate model output was invalid.") from error

        validated = []
        expected_length = (
            FORM_LINE_LENGTH[request.form]
            if request.level == "line"
            else len(request.currentText)
        )
        for candidate in response.candidates:
            invalid = (
                len(candidate.text) != expected_length
                or any(word in candidate.text for word in request.forbidden)
                or any(word not in candidate.text for word in request.mustInclude)
                or any(
                    request.currentText[lock.start : lock.end]
                    != candidate.text[lock.start : lock.end]
                    for lock in request.locks
                )
            )
            validated.append(
                candidate.model_copy(update={"constraintState": "invalid"})
                if invalid
                else candidate
            )
        return CandidateResponse(candidates=validated)
