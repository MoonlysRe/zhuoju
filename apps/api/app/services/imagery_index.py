"""Imagery-term inverted index over the bundled poetry catalog.

The literal similarity check answers "how many characters does this line share
with a former line". This index answers a different question: "who wrote the
same images". It maps a hand-curated imagery lexicon (see
:mod:`app.services.imagery.lexicon`) onto the same decoded catalog the literal
index uses, through the shared
:class:`~app.services.catalog_source.CatalogSource`.

Matching is longest-match and non-overlapping, at most
:data:`MAX_TERMS_PER_LINE` canonical terms per line. Terms are bucketed by their
first character (terms and aliases alike), so a line only compares against the
few lexicon entries that can actually start at its current position instead of
the whole list.

Scoring follows the published contract::

    w(t) = ln((N + 1) / (df(t) + 1)) + 1
    raw   = sum of w(t) for the query/candidate shared terms
    score = min(1.0, raw / sum(w(t) for every query term)
                + 0.10 * [shared categories >= 2]
                + 0.05 * [shared moods >= 2])

A hit must share at least two terms, or one term that is rare in the corpus,
and must reach :data:`MIN_SCORE`. The score is capped at 1.0 by construction.
"""

from __future__ import annotations

import math
import threading
from array import array
from dataclasses import dataclass
from functools import lru_cache

from app.services.catalog_source import (
    EMPTY_CATALOG_MESSAGE,
    LEGACY_CATALOG_MESSAGE,
    CatalogSource,
    load_default_catalog_source,
)
from app.services.imagery.lexicon import (
    CATEGORIES,
    MOODS,
    TERMS,
    ImageryTerm,
)
from app.services.local_similarity_index import (
    SimilarityUnavailableError,
    normalize_text,
)

MAX_TERMS_PER_LINE = 6

# Terms rarer than ``N / RARE_TERM_WINDOW`` may carry a hit on their own. On a
# corpus smaller than the window a single line cannot be "common", so the
# threshold never drops below one occurrence; without the clamp the tiny test
# fixture (and any small private pack) could never return a one-term hit.
RARE_TERM_WINDOW = 5000

MIN_SCORE = 0.25
CATEGORY_BONUS = 0.10
MOOD_BONUS = 0.05

IMAGERY_UNAVAILABLE_MESSAGE = "本地诗词资料包不可用，无法进行意象检查。"


class ImageryUnavailableError(RuntimeError):
    """Raised when the local poetry pack cannot serve imagery matching."""


@dataclass(frozen=True)
class ImageryHit:
    score: float
    shared_terms: tuple[str, ...]
    shared_categories: tuple[str, ...]
    moods: tuple[str, ...]
    line_index: int


@dataclass(frozen=True)
class ImageryResult:
    terms: tuple[tuple[str, str], ...]
    moods: tuple[str, ...]
    hits: tuple[ImageryHit, ...]


def _ordered(values: set[str], order: tuple[str, ...]) -> tuple[str, ...]:
    return tuple(value for value in order if value in values)


class _TermMatcher:
    """Longest-match, non-overlapping matcher over one lexicon snapshot."""

    def __init__(self, terms: tuple[ImageryTerm, ...]) -> None:
        surfaces: dict[str, int] = {}
        buckets: dict[str, list[tuple[str, int]]] = {}
        for term_index, term in enumerate(terms):
            for surface in (term.term, *term.aliases):
                if surface in surfaces:
                    raise ValueError(f"duplicate imagery surface: {surface}")
                surfaces[surface] = term_index
                buckets.setdefault(surface[0], []).append((surface, term_index))
        # Longest first, then by surface, so greedy matching is deterministic.
        self._buckets = {
            first: tuple(
                (surface, term_index, len(surface))
                for surface, term_index in sorted(
                    entries,
                    key=lambda item: (-len(item[0]), item[0]),
                )
            )
            for first, entries in buckets.items()
        }

    def match(self, text: str) -> tuple[int, ...]:
        found: list[int] = []
        buckets = self._buckets
        startswith = text.startswith
        position = 0
        length = len(text)
        while position < length:
            entries = buckets.get(text[position])
            if entries is None:
                position += 1
                continue
            for surface, term_index, surface_length in entries:
                if startswith(surface, position):
                    if term_index not in found:
                        found.append(term_index)
                        if len(found) == MAX_TERMS_PER_LINE:
                            return tuple(found)
                    position += surface_length
                    break
            else:
                position += 1
        return tuple(found)


@lru_cache(maxsize=1)
def _default_matcher() -> _TermMatcher:
    return _TermMatcher(TERMS)


def match_terms(
    text: str,
    terms: tuple[ImageryTerm, ...] = TERMS,
) -> tuple[str, ...]:
    """Return the canonical imagery terms of ``text`` in reading order.

    Separators and traditional characters are normalized first, because users
    may paste a line in either form. The result keeps at most
    :data:`MAX_TERMS_PER_LINE` entries.
    """

    matcher = _default_matcher() if terms is TERMS else _TermMatcher(terms)
    normalized = normalize_text(text)
    return tuple(terms[index].term for index in matcher.match(normalized))


class ImageryIndex:
    """Postings from canonical imagery terms to catalog line indexes."""

    def __init__(
        self,
        source: CatalogSource,
        terms: tuple[ImageryTerm, ...] = TERMS,
    ) -> None:
        if source.catalog.count == 0:
            raise ImageryUnavailableError(EMPTY_CATALOG_MESSAGE)
        if len(source.texts) != source.catalog.count:
            raise ValueError("catalog texts must have one entry per line")
        self.source = source
        self._catalog = source.catalog
        self._count = source.catalog.count
        self._terms = terms
        self._matcher = _TermMatcher(terms)

        postings: list[array[int]] = [array("I") for _ in terms]
        for line_index, text in enumerate(source.texts):
            for term_index in self._matcher.match(text):
                postings[term_index].append(line_index)
        self._postings = tuple(postings)
        self._df = tuple(len(entries) for entries in postings)
        # The logarithm is evaluated once per term; N and df do not change
        # after construction, so every check can reuse the weight.
        self._weights = tuple(
            math.log((self._count + 1) / (df + 1)) + 1 for df in self._df
        )
        self._rare_cutoff = max(1, self._count // RARE_TERM_WINDOW)

    def _shared_candidates(
        self,
        matched: tuple[int, ...],
    ) -> dict[int, list[int]]:
        shared: dict[int, list[int]] = {}
        for term_index in matched:
            for line_index in self._postings[term_index]:
                per_line = shared.get(line_index)
                if per_line is None:
                    shared[line_index] = [term_index]
                else:
                    per_line.append(term_index)
        return shared

    def check(self, text: str, limit: int) -> ImageryResult:
        normalized = normalize_text(text)
        matched = self._matcher.match(normalized)
        if not matched:
            return ImageryResult(terms=(), moods=(), hits=())

        query_terms = tuple(self._terms[index] for index in matched)
        query_moods = {mood for term in query_terms for mood in term.moods}
        terms = tuple((term.term, term.category) for term in query_terms)
        if limit <= 0:
            return ImageryResult(terms=terms, moods=_ordered(query_moods, MOODS), hits=())
        total_weight = sum(self._weights[index] for index in matched)

        ranked: list[tuple[float, int, list[int], set[str], set[str]]] = []
        for line_index, shared_indices in self._shared_candidates(matched).items():
            if self.source.texts[line_index] == normalized:
                continue
            if len(shared_indices) < 2 and self._df[shared_indices[0]] > self._rare_cutoff:
                continue
            raw = sum(self._weights[index] for index in shared_indices)
            shared_categories = {self._terms[index].category for index in shared_indices}
            shared_moods = {
                mood for index in shared_indices for mood in self._terms[index].moods
            }
            score = raw / total_weight
            if len(shared_categories) >= 2:
                score += CATEGORY_BONUS
            if len(shared_moods & query_moods) >= 2:
                score += MOOD_BONUS
            score = min(1.0, score)
            if score < MIN_SCORE:
                continue
            ranked.append(
                (score, line_index, shared_indices, shared_categories, shared_moods)
            )

        # Deterministic order: score first, then the published material id.
        ranked.sort(key=lambda item: (-item[0], self._catalog.material_id_at(item[1])))

        hits: list[ImageryHit] = []
        per_poem: dict[int, int] = {}
        for score, line_index, shared_indices, shared_categories, shared_moods in ranked:
            # poem_positions is interned on (title, author, dynasty, source):
            # unrelated works with the same metadata collapse into one
            # position (e.g. hundreds of 鹧鸪天 entries). The id prefix is the
            # actual work identity; ids without a prefix fall back to the
            # metadata group because there is nothing better to group by.
            key_position = self._catalog.key_positions[line_index]
            poem_identity = (
                key_position
                if key_position >= 0
                else ~self._catalog.poem_positions[line_index]
            )
            used = per_poem.get(poem_identity, 0)
            # Two lines from one poem is enough to show how it handles the
            # image; more would let a long poem crowd out every other voice.
            if used >= 2:
                continue
            per_poem[poem_identity] = used + 1
            hits.append(
                ImageryHit(
                    score=score,
                    shared_terms=tuple(self._terms[index].term for index in shared_indices),
                    shared_categories=_ordered(shared_categories, CATEGORIES),
                    moods=_ordered(shared_moods, MOODS),
                    line_index=line_index,
                )
            )
            if len(hits) >= limit:
                break

        return ImageryResult(
            terms=terms,
            moods=_ordered(query_moods, MOODS),
            hits=tuple(hits),
        )


def _imagery_error(error: SimilarityUnavailableError) -> ImageryUnavailableError:
    message = str(error)
    if message in (EMPTY_CATALOG_MESSAGE, LEGACY_CATALOG_MESSAGE):
        # These two already explain the imagery failure; everything else is
        # similarity-specific copy ("无法进行相似度检查") and is replaced with a
        # message the imagery panel can show verbatim.
        return ImageryUnavailableError(message)
    return ImageryUnavailableError(IMAGERY_UNAVAILABLE_MESSAGE)


_IMAGERY_INDEX_LOCK = threading.Lock()
_IMAGERY_INDEX: ImageryIndex | None = None


@lru_cache(maxsize=1)
def load_default_imagery_index() -> ImageryIndex:
    """Load the imagery index from the installed pack, building it once.

    ``lru_cache`` does not deduplicate concurrent misses, so the build is
    double-checked under a lock: the first caller decodes and indexes the pack,
    later callers reuse the same object without even taking the lock.
    """

    global _IMAGERY_INDEX
    index = _IMAGERY_INDEX
    if index is not None:
        return index
    with _IMAGERY_INDEX_LOCK:
        if _IMAGERY_INDEX is None:
            try:
                source = load_default_catalog_source()
            except SimilarityUnavailableError as error:
                raise _imagery_error(error) from error
            _IMAGERY_INDEX = ImageryIndex(source)
        return _IMAGERY_INDEX


def clear_imagery_index_cache() -> None:
    """Drop the cached index; tests call this after changing the pack manifest."""

    global _IMAGERY_INDEX
    with _IMAGERY_INDEX_LOCK:
        _IMAGERY_INDEX = None
    load_default_imagery_index.cache_clear()
