from __future__ import annotations

from difflib import SequenceMatcher

from sqlalchemy import text

from app.db.session import get_engine
from app.schemas.similarity import (
    SimilarityMatch,
    SimilarityRequest,
    SimilarityResponse,
    SimilaritySource,
)


class SimilarityUnavailableError(RuntimeError):
    pass


def _normalize(value: str) -> str:
    return "".join(value.split())


def classify_similarity(
    query: str,
    candidate: str,
) -> tuple[str, float] | None:
    left = _normalize(query)
    right = _normalize(candidate)
    if len(left) < 2 or len(right) < 2:
        return None
    if left == right:
        return "exact", 1.0

    if len(left) == len(right):
        differences = sum(a != b for a, b in zip(left, right, strict=True))
        if 1 <= differences <= 2:
            return "one_char", 1 - differences / len(left)

    ratio = SequenceMatcher(a=left, b=right).ratio()
    if ratio >= 0.7:
        return "high", ratio
    if ratio >= 0.5:
        return "thematic", ratio
    return None


class SimilarityService:
    async def check(self, request: SimilarityRequest) -> SimilarityResponse:
        try:
            engine = get_engine()
        except RuntimeError as error:
            raise SimilarityUnavailableError("Similarity database is not configured.") from error

        statement = text(
            """
            SELECT p.id || ':' || l.line_index AS id,
                   l.line_text AS "lineText",
                   p.title AS title,
                   p.author AS author,
                   p.dynasty AS dynasty,
                   d.repository AS "sourceName",
                   p.source_url AS "sourceUrl"
              FROM poem_lines l
              JOIN poems p ON p.id = l.poem_id
              JOIN source_datasets d ON d.id = p.source_dataset_id
             WHERE similarity(l.line_text, :query) >= 0.35
             ORDER BY similarity(l.line_text, :query) DESC
             LIMIT :limit
            """
        )
        matches: list[SimilarityMatch] = []
        with engine.connect() as connection:
            rows = connection.execute(
                statement,
                {"query": request.text, "limit": request.limit},
            ).mappings()
            for row in rows:
                source = SimilaritySource(**dict(row))
                classified = classify_similarity(request.text, source.lineText)
                if classified:
                    level, score = classified
                    matches.append(
                        SimilarityMatch(level=level, score=score, source=source)
                    )
        return SimilarityResponse(matches=matches[: request.limit])
