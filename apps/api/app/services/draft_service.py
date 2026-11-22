from __future__ import annotations

import re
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
FORM_DIRECTIONS = {
    "wujue": "五言绝句，共四句，每句恰好五字",
    "qijue": "七言绝句，共四句，每句恰好七字",
    "wulv": "五言律诗，共八句，每句恰好五字",
    "qilv": "七言律诗，共八句，每句恰好七字",
}
POEM_PUNCTUATION = re.compile(
    r"[\s，,。；;：:、！？!?（）()《》〈〉“”\"'‘’]"
)
NON_LITERAL_CONSTRAINT_MARKERS = re.compile(
    r"(保留|围绕|展开|对照|关系|结构|主旨|意境|情绪|不得|不要|避免|通过)"
)
LINE_PUNCTUATION = re.compile(r"[\s，,。；;：:、！？!?—\"“”'‘’]")


def literal_requirements(values: list[str], line_length: int) -> list[str]:
    """Keep only constraints that can occur verbatim inside one poem line."""
    return [
        value.strip()
        for value in values
        if value.strip()
        and len(value.strip()) <= line_length
        and not LINE_PUNCTUATION.search(value)
        and not NON_LITERAL_CONSTRAINT_MARKERS.search(value)
    ]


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
        line_count, line_length = FORM_LAYOUTS[request.form]
        required_words = literal_requirements(request.mustInclude, line_length)
        messages = self._messages(request)
        last_error: ModelOutputInvalid | None = None

        for attempt in range(2):
            try:
                output = await self.llm.complete_json(
                    config,
                    messages=messages,
                    schema=DraftResponse,
                )
                response = self._normalize_response(
                    DraftResponse.model_validate(output)
                )
                self._validate_response(
                    request,
                    response,
                    line_count=line_count,
                    line_length=line_length,
                    required_words=required_words,
                )
                return response
            except ValidationError as error:
                last_error = ModelOutputInvalid(
                    "模型返回的初稿结构不完整，请重试。"
                )
                last_error.__cause__ = error
            except ModelOutputInvalid as error:
                last_error = error

            if attempt == 0:
                messages = [
                    *messages,
                    {
                        "role": "user",
                        "content": (
                            "上一轮结果未通过硬性格式校验。"
                            f"请重新生成完整三份初稿：{FORM_DIRECTIONS[request.form]}；"
                            "每行只输出汉字，不要加入标点、空格、序号或解释。"
                        ),
                    },
                ]

        assert last_error is not None
        raise last_error

    def _messages(self, request: DraftRequest) -> list[dict[str, str]]:
        return [
            {"role": "system", "content": self.system_prompt},
            {
                "role": "user",
                "content": (
                    request.model_dump_json()
                    + "\n硬性格式："
                    + FORM_DIRECTIONS[request.form]
                    + "。每行只输出汉字，不要加入标点、空格、序号或解释。"
                ),
            },
        ]

    @staticmethod
    def _normalize_response(response: DraftResponse) -> DraftResponse:
        return response.model_copy(
            update={
                "variants": [
                    variant.model_copy(
                        update={
                            "lines": [
                                POEM_PUNCTUATION.sub("", line)
                                for line in variant.lines
                            ]
                        }
                    )
                    for variant in response.variants
                ]
            }
        )

    @staticmethod
    def _validate_response(
        request: DraftRequest,
        response: DraftResponse,
        *,
        line_count: int,
        line_length: int,
        required_words: list[str],
    ) -> None:
        for variant in response.variants:
            if len(variant.lines) != line_count or any(
                len(line) != line_length for line in variant.lines
            ):
                raise ModelOutputInvalid("初稿没有符合当前诗体的句数和字数，请重新生成。")
            joined = "\n".join(variant.lines)
            if any(word in joined for word in request.forbidden):
                raise ModelOutputInvalid("初稿出现了简报中设置的禁用词，请检查或重新生成。")
            if any(word not in joined for word in required_words):
                raise ModelOutputInvalid("初稿没有完整包含简报中的必含词，请检查或重新生成。")
            for lock in request.locks:
                lock = DraftLock.model_validate(lock)
                current = (
                    request.currentLines[lock.lineIndex]
                    if lock.lineIndex < len(request.currentLines)
                    else ""
                )
                candidate_line = variant.lines[lock.lineIndex]
                if current[lock.start : lock.end] != candidate_line[lock.start : lock.end]:
                    raise ModelOutputInvalid("初稿改动了已锁定内容，请重新生成。")
