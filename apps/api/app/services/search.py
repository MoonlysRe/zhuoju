from __future__ import annotations

from collections import Counter

from pydantic import BaseModel, ConfigDict
from sqlalchemy import text

from app.db.session import get_engine
from app.schemas.search import (
    SearchRequest,
    SearchResponse,
    SearchResultItem,
    SourceTier,
)

RRF_CONSTANT = 60


class SearchCandidate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    lineText: str
    title: str
    author: str
    dynasty: str
    sourceName: str
    sourceTier: SourceTier
    sourceUrl: str | None
    lineLength: int


class SearchUnavailableError(RuntimeError):
    """Raised when no public database is configured."""


def _passes_filters(candidate: SearchCandidate, request: SearchRequest) -> bool:
    if request.dynasty and request.dynasty not in candidate.dynasty:
        return False
    if request.author and request.author not in candidate.author:
        return False
    if request.line_length and request.line_length != candidate.lineLength:
        return False
    return not (request.source_tiers and candidate.sourceTier not in request.source_tiers)


def _rrf_score(position: int) -> float:
    return 1.0 / (RRF_CONSTANT + position + 1)


def fuse_and_rank(
    candidates: list[SearchCandidate],
    *,
    keyword_ids: list[str],
    semantic_ids: list[str],
    request: SearchRequest,
) -> list[SearchResultItem]:
    keyword_rank = {item_id: index for index, item_id in enumerate(keyword_ids)}
    semantic_rank = {item_id: index for index, item_id in enumerate(semantic_ids)}
    eligible_ids = set(keyword_ids if request.mode == "keyword" else semantic_ids)
    if request.mode == "hybrid":
        eligible_ids = set(keyword_ids) | set(semantic_ids)

    scored: list[tuple[float, SearchCandidate]] = []
    for candidate in candidates:
        if candidate.id not in eligible_ids or not _passes_filters(candidate, request):
            continue
        score = 0.0
        if request.mode in {"keyword", "hybrid"} and candidate.id in keyword_rank:
            score += _rrf_score(keyword_rank[candidate.id])
        if request.mode in {"semantic", "hybrid"} and candidate.id in semantic_rank:
            score += _rrf_score(semantic_rank[candidate.id])
        scored.append((score, candidate))

    scored.sort(key=lambda item: (-item[0], item[1].id))
    diversified: list[tuple[float, SearchCandidate]] = []
    author_counts: Counter[str] = Counter()
    for score, candidate in scored:
        if (
            len(diversified) < 8
            and not request.author
            and candidate.author
            and author_counts[candidate.author] >= 2
        ):
            continue
        diversified.append((score, candidate))
        author_counts[candidate.author] += 1
        if len(diversified) >= request.limit:
            break

    return [
        SearchResultItem(
            id=candidate.id,
            lineText=candidate.lineText,
            title=candidate.title,
            author=candidate.author,
            dynasty=candidate.dynasty,
            sourceName=candidate.sourceName,
            sourceTier=candidate.sourceTier,
            sourceUrl=candidate.sourceUrl,
            score=round(score, 8),
            fitReason=(
                "关键词与语义结果融合排序"
                if request.mode == "hybrid"
                else f"{request.mode} 检索命中"
            ),
        )
        for score, candidate in diversified
    ]


class SearchService:
    async def search(self, request: SearchRequest) -> SearchResponse:
        items = await self.search_against_database(
            query=request.query,
            mode=request.mode,
            limit=request.limit,
        )
        return SearchResponse(items=items, mode=request.mode)

    async def search_against_database(
        self,
        *,
        query: str,
        mode: str,
        limit: int,
    ) -> list[SearchResultItem]:
        try:
            engine = get_engine()
        except RuntimeError as error:
            raise SearchUnavailableError("Public retrieval database is not configured.") from error

        statement = text(
            """
            SELECT p.id || ':' || l.line_index AS id,
                   l.line_text AS "lineText",
                   p.title AS title,
                   p.author AS author,
                   p.dynasty AS dynasty,
                   d.repository AS "sourceName",
                   'primary' AS "sourceTier",
                   p.source_url AS "sourceUrl",
                   l.line_length AS "lineLength",
                   similarity(l.line_text, :query) AS score
              FROM poem_lines l
              JOIN poems p ON p.id = l.poem_id
              JOIN source_datasets d ON d.id = p.source_dataset_id
             WHERE l.line_text ILIKE :pattern
                OR p.title ILIKE :pattern
                OR p.author ILIKE :pattern
             ORDER BY score DESC, id
             LIMIT :limit
            """
        )
        with engine.connect() as connection:
            rows = connection.execute(
                statement,
                {"query": query, "pattern": f"%{query}%", "limit": limit},
            ).mappings()
            return [
                SearchResultItem(
                    **dict(row),
                    fitReason=f"{mode} 检索命中",
                )
                for row in rows
            ]
