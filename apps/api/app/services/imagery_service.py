from __future__ import annotations

import json
from pathlib import Path
from typing import Protocol

from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from app.schemas.imagery import (
    ImageryAiSummary,
    ImageryAiVerdict,
    ImageryJudgement,
    ImageryJudgements,
    ImageryMatch,
    ImageryRequest,
    ImageryResponse,
    ImageryTermOut,
)
from app.schemas.similarity import SimilaritySource
from app.services.imagery_index import (
    ImageryHit,
    ImageryIndex,
    load_default_imagery_index,
)
from app.services.llm.base import LlmConfig, LlmRequestError, ModelOutputInvalid

PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "imagery.md"

# The model never sees more than this many candidates: the request has to stay
# small enough to answer in one call, and the panel shows fewer anyway.
AI_CANDIDATE_LIMIT = 12

# Higher rank sorts later. Candidates the model skipped keep their score order
# but stay ahead of the ones it judged unrelated.
_AI_RANK = {"same_imagery": 0, "related": 1, None: 2, "unrelated": 3}


class JsonLlmClient(Protocol):
    async def complete_json(
        self,
        config: LlmConfig | None,
        *,
        messages: list[dict[str, str]],
        schema: type[ImageryJudgements],
        timeout: float = 90.0,
    ) -> dict[str, object]: ...


class ImageryService:
    def __init__(
        self,
        index: ImageryIndex | None = None,
        llm: JsonLlmClient | None = None,
    ) -> None:
        self._index = index
        self.llm = llm
        self.system_prompt = PROMPT_PATH.read_text(encoding="utf-8")

    def _resolve_index(self) -> ImageryIndex:
        return self._index or load_default_imagery_index()

    async def check(
        self,
        request: ImageryRequest,
        config: LlmConfig | None = None,
    ) -> ImageryResponse:
        # Both the pack decode and the scan over 562k lines are blocking work.
        index = await run_in_threadpool(self._resolve_index)
        # The optional review looks at a wider slice than the panel shows so it
        # can promote a candidate the local ranking put just outside the six.
        candidate_limit = (
            max(request.limit, AI_CANDIDATE_LIMIT) if request.useAi else request.limit
        )
        result = await run_in_threadpool(index.check, request.text, candidate_limit)
        catalog = index.source.catalog

        matches = [self._match(catalog, hit) for hit in result.hits]
        ai = ImageryAiSummary(status="disabled")

        if request.useAi:
            if not matches:
                # No candidate means there is nothing to review: never pay for
                # a model call that can only answer with an empty list.
                ai = ImageryAiSummary(status="disabled")
            elif config is None:
                ai = ImageryAiSummary(status="unconfigured")
            elif self.llm is None:
                ai = ImageryAiSummary(status="failed")
            else:
                try:
                    verdicts = await self._judge(request.text, matches, config)
                except (ModelOutputInvalid, LlmRequestError, ValidationError):
                    # The imagery result is still useful without the model, so a
                    # failed re-rank degrades instead of failing the request.
                    ai = ImageryAiSummary(status="failed")
                else:
                    if not verdicts:
                        # The model answered, but none of its verdicts named a
                        # candidate we sent. Reporting "applied" would make the
                        # UI claim a re-rank that never happened.
                        ai = ImageryAiSummary(status="failed")
                    else:
                        self._merge(matches, verdicts)
                        matches.sort(
                            key=lambda item: (
                                _AI_RANK[item.ai.level if item.ai else None],
                                -item.score,
                            )
                        )
                        ai = ImageryAiSummary(status="applied")

        return ImageryResponse(
            queryTerms=[
                ImageryTermOut(term=term, category=category)
                for term, category in result.terms
            ],
            queryMoods=list(result.moods),
            matches=matches[: request.limit],
            ai=ai,
        )

    def _match(self, catalog: object, hit: ImageryHit) -> ImageryMatch:
        poem = catalog.poem_at(hit.line_index)
        source = catalog.source_at(hit.line_index)
        source_url = str(source.get("url") or "")
        return ImageryMatch(
            score=hit.score,
            sharedTerms=list(hit.shared_terms),
            sharedCategories=list(hit.shared_categories),
            moods=list(hit.moods),
            source=SimilaritySource(
                id=catalog.material_id_at(hit.line_index),
                lineText=catalog.line_texts[hit.line_index],
                title=str(poem.get("title") or ""),
                author=str(poem.get("author") or ""),
                dynasty=str(poem.get("dynasty") or ""),
                sourceName=str(source.get("name") or ""),
                sourceUrl=source_url or None,
            ),
        )

    async def _judge(
        self,
        text: str,
        matches: list[ImageryMatch],
        config: LlmConfig,
    ) -> list[ImageryJudgement]:
        if self.llm is None:
            return []
        candidates = [
            {
                "id": match.source.id,
                "lineText": match.source.lineText,
                "title": match.source.title,
                "author": match.source.author,
                "dynasty": match.source.dynasty,
            }
            for match in matches[:AI_CANDIDATE_LIMIT]
        ]
        output = await self.llm.complete_json(
            config,
            messages=[
                {"role": "system", "content": self.system_prompt},
                {
                    "role": "user",
                    "content": json.dumps(
                        {"line": text, "candidates": candidates},
                        ensure_ascii=False,
                    ),
                },
            ],
            schema=ImageryJudgements,
            timeout=30.0,
        )
        parsed = ImageryJudgements.model_validate(output)
        known = {match.source.id for match in matches}
        seen: set[str] = set()
        verdicts: list[ImageryJudgement] = []
        for verdict in parsed.judgements:
            if verdict.id in known and verdict.id not in seen:
                seen.add(verdict.id)
                verdicts.append(verdict)
        return verdicts

    @staticmethod
    def _merge(matches: list[ImageryMatch], verdicts: list[ImageryJudgement]) -> None:
        by_id = {verdict.id: verdict for verdict in verdicts}
        for match in matches:
            verdict = by_id.get(match.source.id)
            if verdict is not None:
                match.ai = ImageryAiVerdict(level=verdict.level, reason=verdict.reason)
