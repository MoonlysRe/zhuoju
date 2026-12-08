"""Compact bigram inverted index for the bundled poetry catalog.

The index stores only the bigram vocabulary and one flat postings array (CSR):
``codes[i]`` owns ``postings[offsets[i]:offsets[i + 1]]``. Building it needs
two passes over the (already normalized and cached) line texts, which keeps the
peak memory at a few hundred megabytes for the full 562k-line catalog instead
of one Python list per bigram.

Bigrams are encoded as ``(ord(first) << 21) | ord(second)`` so a single
``array('Q')`` entry represents any Unicode bigram.
"""

from __future__ import annotations

import heapq
from array import array
from bisect import bisect_left
from collections.abc import Sequence
from difflib import SequenceMatcher
from typing import TYPE_CHECKING

from opencc import OpenCC

from app.schemas.similarity import (
    SimilarityMatch,
    SimilarityResponse,
    SimilaritySource,
)
from app.services.poetry_catalog import ColumnarCatalog

if TYPE_CHECKING:  # pragma: no cover - import cycle at runtime
    from app.services.catalog_source import CatalogSource

SIMPLIFIED = OpenCC("t2s")

CANDIDATE_POOL = 5000

# Characters that carry no line-level similarity signal. Whitespace is removed
# in the same pass, matching the classifier and the PostgreSQL candidate filter.
_IGNORED_CHARACTERS = frozenset("，。！？；：、,.!?;:")

_UINT32_LIMIT = 2**32


class SimilarityUnavailableError(RuntimeError):
    """Raised when no local or PostgreSQL similarity source is usable."""


def strip_separators(value: str) -> str:
    """Drop whitespace and punctuation without converting character variants."""

    return "".join(
        character
        for character in value
        if not character.isspace() and character not in _IGNORED_CHARACTERS
    )


def normalize_text(value: str) -> str:
    """Normalize a similarity query: strip separators, then convert to t2s."""

    return strip_separators(SIMPLIFIED.convert(value))


def classify_similarity(
    query: str,
    candidate: str,
) -> tuple[str, float] | None:
    left = strip_separators(query)
    right = strip_separators(candidate)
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


def bigram_codes(text: str) -> set[int]:
    """Return the unique bigram codes of a normalized text."""

    return {
        (ord(text[offset]) << 21) | ord(text[offset + 1])
        for offset in range(len(text) - 1)
    }


def build_postings(texts: Sequence[str]) -> tuple[array[int], array[int], array[int]]:
    """Build the CSR bigram index with two passes over the cached texts."""

    counts: dict[int, int] = {}
    for text in texts:
        for code in bigram_codes(text):
            counts[code] = counts.get(code, 0) + 1

    if not counts:
        return array("Q"), array("I", [0]), array("I")

    codes = array("Q")
    offsets = array("I", [0])
    total = 0
    for code in sorted(counts):
        total += counts[code]
        if total >= _UINT32_LIMIT:
            raise SimilarityUnavailableError("本地诗词资料包过大，无法建立相似度索引。")
        codes.append(code)
        offsets.append(total)
        # Reuse the counting dict as the code -> position lookup so no second
        # dict of vocabulary size is alive during the fill pass.
        counts[code] = len(codes) - 1

    postings = array("I", [0]) * total
    cursors = offsets[:-1]
    for line_index, text in enumerate(texts):
        for code in bigram_codes(text):
            position = counts[code]
            cursor = cursors[position]
            postings[cursor] = line_index
            cursors[position] = cursor + 1
    return codes, offsets, postings


class CatalogSimilarityIndex:
    """Bigram candidate retrieval plus the shared similarity classifier."""

    def __init__(
        self,
        catalog: ColumnarCatalog,
        texts: tuple[str, ...] | None = None,
    ) -> None:
        if catalog.count == 0:
            raise SimilarityUnavailableError("本地诗词资料包中的诗词目录为空。")
        self.catalog = catalog
        if texts is None:
            # The pack builder already runs OpenCC over ``searchText`` (see
            # scripts/build_local_poetry_library.py), so converting all 562k
            # lines again would add ~20 seconds of startup for no gain. Queries
            # still go through normalize_text because users may type traditional
            # characters.
            texts = tuple(strip_separators(text) for text in catalog.search_texts)
        elif len(texts) != catalog.count:
            raise ValueError("catalog texts must have one entry per line")
        self._texts = texts
        self._codes, self._offsets, self._postings = build_postings(self._texts)

    @classmethod
    def from_catalog(cls, catalog: ColumnarCatalog) -> CatalogSimilarityIndex:
        return cls(catalog)

    @classmethod
    def from_source(cls, source: CatalogSource) -> CatalogSimilarityIndex:
        """Reuse an already decoded and normalized :class:`CatalogSource`."""

        return cls(source.catalog, source.texts)

    def _candidate_counts(self, query: str) -> dict[int, int]:
        counts: dict[int, int] = {}
        for code in bigram_codes(query):
            position = bisect_left(self._codes, code)
            if position >= len(self._codes) or self._codes[position] != code:
                continue
            start = self._offsets[position]
            end = self._offsets[position + 1]
            for offset in range(start, end):
                line_index = self._postings[offset]
                counts[line_index] = counts.get(line_index, 0) + 1
        return counts

    def check(self, query: str, limit: int) -> SimilarityResponse:
        normalized = normalize_text(query)
        if len(normalized) < 2:
            return SimilarityResponse(matches=[])

        counts = self._candidate_counts(normalized)
        if not counts:
            return SimilarityResponse(matches=[])

        if len(counts) > CANDIDATE_POOL:
            pool = heapq.nlargest(
                CANDIDATE_POOL,
                counts.items(),
                # Deterministic ties: prefer higher overlap, then the earlier line.
                key=lambda item: (item[1], -item[0]),
            )
        else:
            pool = list(counts.items())

        ranked: list[tuple[str, float, str, int]] = []
        for line_index, _ in pool:
            classified = classify_similarity(normalized, self._texts[line_index])
            if classified is None:
                continue
            level, score = classified
            material_id = self.catalog.material_id_at(line_index)
            ranked.append((level, score, material_id, line_index))
        ranked.sort(key=lambda item: (-item[1], item[2]))

        matches: list[SimilarityMatch] = []
        for level, score, material_id, line_index in ranked[:limit]:
            poem = self.catalog.poem_at(line_index)
            source = self.catalog.source_at(line_index)
            matches.append(
                SimilarityMatch(
                    level=level,
                    score=score,
                    source=SimilaritySource(
                        id=material_id,
                        lineText=self.catalog.line_texts[line_index],
                        title=str(poem.get("title") or ""),
                        author=str(poem.get("author") or ""),
                        dynasty=str(poem.get("dynasty") or ""),
                        sourceName=str(source.get("name") or ""),
                        sourceUrl=(
                            str(source["url"]) if source.get("url") else None
                        ),
                    ),
                )
            )
        return SimilarityResponse(matches=matches)
