from __future__ import annotations

import json
import threading
from collections import Counter, defaultdict
from collections.abc import Callable
from functools import lru_cache
from pathlib import Path

from sqlalchemy import text
from starlette.concurrency import run_in_threadpool

from app.db.session import get_engine
from app.schemas.similarity import (
    SimilarityMatch,
    SimilarityRequest,
    SimilarityResponse,
    SimilaritySource,
)
from app.services.local_similarity_index import (
    SIMPLIFIED,
    CatalogSimilarityIndex,
    SimilarityUnavailableError,
    classify_similarity,
    strip_separators,
)
from app.services.material_corpus import (
    MaterialCorpusError,
    get_default_material_corpus_repository,
)
from app.services.poetry_catalog import (
    CatalogFormatError,
    decode_columnar_catalog,
    is_columnar_catalog,
)

# pg_trgm needs a locale that treats CJK as alphabetic, which a plain
# UTF-8/C-locale cluster does not have. Candidate selection therefore uses
# character fragments (2-char shingles) and lets Python rank the candidates.
CANDIDATE_POOL = 2000
MAX_FRAGMENTS = 6

# Serializes the one-off local index build; see SimilarityService._resolve_local_index.
_LOCAL_INDEX_LOCK = threading.Lock()


def select_fragments(text: str) -> list[str]:
    """Pick a few 2-char shingles from the query for a LIKE candidate filter."""

    normalized = strip_separators(SIMPLIFIED.convert(text))
    if len(normalized) < 2:
        return [text] if text.strip() else []
    fragments: list[str] = []
    for start in range(len(normalized) - 1):
        fragment = normalized[start : start + 2]
        if fragment not in fragments:
            fragments.append(fragment)
        if len(fragments) >= MAX_FRAGMENTS:
            break
    if normalized not in fragments:
        fragments.append(normalized)
    return fragments


class SimilarityService:
    def __init__(
        self,
        *,
        local_index: (
            LocalPoetrySimilarityIndex | CatalogSimilarityIndex | None
        ) = None,
        engine_factory: Callable[[], object] = get_engine,
    ) -> None:
        self.local_index = local_index
        self.engine_factory = engine_factory

    def _resolve_local_index(
        self,
    ) -> LocalPoetrySimilarityIndex | CatalogSimilarityIndex:
        if self.local_index is not None:
            return self.local_index
        # Building the index takes seconds for the full catalog. The lock keeps
        # two concurrent first requests from building (and keeping) two copies;
        # cached lookups still pay only for an uncontended lock.
        with _LOCAL_INDEX_LOCK:
            try:
                return load_default_local_similarity_index()
            except SimilarityUnavailableError:
                raise
            except (OSError, ValueError, MaterialCorpusError) as local_error:
                raise SimilarityUnavailableError(
                    "本地诗词资料库不可用，无法进行相似度检查。"
                ) from local_error

    async def check(self, request: SimilarityRequest) -> SimilarityResponse:
        try:
            engine = self.engine_factory()
        except RuntimeError:
            # Loading the index parses tens of megabytes and sweeps 562k lines,
            # so both the load and the scan run in the threadpool: doing them on
            # the event loop would stall every other request for seconds.
            index = await run_in_threadpool(self._resolve_local_index)
            return await run_in_threadpool(index.check, request.text, request.limit)

        fragments = [f"%{fragment}%" for fragment in select_fragments(request.text)]
        if not fragments:
            return SimilarityResponse(matches=[])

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
             WHERE l.line_text LIKE ANY(:fragments)
                OR p.title LIKE ANY(:fragments)
                OR p.author LIKE ANY(:fragments)
             LIMIT :pool
            """
        )
        # Compare on the simplified form of both sides so 繁/简 variants of the
        # same line are not missed; the classifier itself only sees characters.
        query = SIMPLIFIED.convert(request.text)
        matches: list[SimilarityMatch] = []
        with engine.connect() as connection:
            rows = connection.execute(
                statement,
                {"fragments": fragments, "pool": CANDIDATE_POOL},
            ).mappings()
            for row in rows:
                source = SimilaritySource(**dict(row))
                classified = classify_similarity(
                    query, SIMPLIFIED.convert(source.lineText)
                )
                if classified:
                    level, score = classified
                    matches.append(
                        SimilarityMatch(level=level, score=score, source=source)
                    )
        matches.sort(key=lambda item: (-item.score, item.source.id))
        return SimilarityResponse(matches=matches[: request.limit])


class LocalPoetrySimilarityIndex:
    def __init__(self, materials: list[dict[str, object]]) -> None:
        self.materials = materials
        self.bigrams: dict[str, list[int]] = defaultdict(list)
        for index, material in enumerate(materials):
            search_text = strip_separators(
                str(material.get("searchText") or material.get("lineText") or "")
            )
            for bigram in {
                search_text[offset : offset + 2]
                for offset in range(max(0, len(search_text) - 1))
            }:
                self.bigrams[bigram].append(index)

    @classmethod
    def from_path(cls, path: Path) -> LocalPoetrySimilarityIndex:
        payload = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(payload, list):
            raise TypeError("local poetry materials must be a JSON array")
        return cls(payload)

    def check(self, query: str, limit: int) -> SimilarityResponse:
        normalized = strip_separators(SIMPLIFIED.convert(query))
        candidates: Counter[int] = Counter()
        for bigram in {
            normalized[offset : offset + 2]
            for offset in range(max(0, len(normalized) - 1))
        }:
            candidates.update(self.bigrams.get(bigram, ()))

        candidate_indices = [
            index
            for index, _ in candidates.most_common(5000)
        ]
        if not candidate_indices:
            return SimilarityResponse(matches=[])

        matches: list[SimilarityMatch] = []
        for index in candidate_indices:
            material = self.materials[index]
            candidate_text = strip_separators(
                str(material.get("searchText") or material.get("lineText") or "")
            )
            classified = classify_similarity(normalized, candidate_text)
            if not classified:
                continue
            level, score = classified
            source = SimilaritySource(
                id=str(material["id"]),
                lineText=str(material["lineText"]),
                title=str(material.get("title") or ""),
                author=str(material.get("author") or ""),
                dynasty=str(material.get("dynasty") or ""),
                sourceName=str(material.get("sourceName") or ""),
                sourceUrl=(
                    str(material["sourceUrl"])
                    if material.get("sourceUrl")
                    else None
                ),
            )
            matches.append(
                SimilarityMatch(level=level, score=score, source=source)
            )

        matches.sort(key=lambda item: (-item.score, item.source.id))
        return SimilarityResponse(matches=matches[:limit])


MISSING_PACK_MESSAGE = "未安装本地诗词资料包，无法进行相似度检查。"
INVALID_CATALOG_MESSAGE = "本地诗词资料包目录格式不合法。"
EMPTY_CATALOG_MESSAGE = "本地诗词资料包中的诗词目录为空。"


def _unreadable_pack() -> SimilarityUnavailableError:
    return SimilarityUnavailableError(
        "本地诗词资料包无法读取，无法进行相似度检查。"
    )


@lru_cache(maxsize=1)
def load_default_local_similarity_index() -> (
    LocalPoetrySimilarityIndex | CatalogSimilarityIndex
):
    """Load the poetry index bundled with the material pack.

    The manifest and its catalog are the only contract: a columnar catalog is
    decoded into a compact bigram index, while the legacy record-array shape is
    still served by :class:`LocalPoetrySimilarityIndex`.
    """

    try:
        repository = get_default_material_corpus_repository()
        path = repository.get_material_path()
    except (OSError, ValueError, MaterialCorpusError) as error:
        raise SimilarityUnavailableError(MISSING_PACK_MESSAGE) from error
    if not path.is_file():
        raise SimilarityUnavailableError(MISSING_PACK_MESSAGE)
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except OSError as error:
        raise _unreadable_pack() from error
    except ValueError as error:
        raise SimilarityUnavailableError(INVALID_CATALOG_MESSAGE) from error

    if is_columnar_catalog(payload):
        try:
            catalog = decode_columnar_catalog(payload)
        except CatalogFormatError as error:
            raise SimilarityUnavailableError(INVALID_CATALOG_MESSAGE) from error
        return CatalogSimilarityIndex.from_catalog(catalog)

    if isinstance(payload, list):
        if not payload:
            raise SimilarityUnavailableError(EMPTY_CATALOG_MESSAGE)
        if not all(isinstance(item, dict) for item in payload):
            raise SimilarityUnavailableError(INVALID_CATALOG_MESSAGE)
        return LocalPoetrySimilarityIndex(payload)

    if isinstance(payload, dict) and isinstance(payload.get("records"), list):
        records = payload["records"]
        if not records:
            raise SimilarityUnavailableError(EMPTY_CATALOG_MESSAGE)
        if not all(isinstance(item, dict) for item in records):
            raise SimilarityUnavailableError(INVALID_CATALOG_MESSAGE)
        return LocalPoetrySimilarityIndex(records)

    raise SimilarityUnavailableError(INVALID_CATALOG_MESSAGE)
