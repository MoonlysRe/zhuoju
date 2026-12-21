"""One decoded poetry catalog shared by every local index.

The literal similarity index and the imagery index need the same two things: a
decoded :class:`~app.services.poetry_catalog.ColumnarCatalog` and one
separator-free search text per line. Decoding the 47.5 MiB catalog and
normalizing 562k lines twice would cost seconds and tens of megabytes, so both
indexes read the single :class:`CatalogSource` cached here.

The pack manifest is still the only contract; this module owns the error
classification that used to live in ``similarity_service``: missing pack,
unreadable file, invalid catalog, empty catalog, and the legacy record-array
format that no longer has a source.
"""

from __future__ import annotations

import json
import threading
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

from app.services.local_similarity_index import (
    SimilarityUnavailableError,
    strip_separators,
)
from app.services.material_corpus import (
    MaterialCorpusError,
    get_default_material_corpus_repository,
)
from app.services.poetry_catalog import (
    CatalogFormatError,
    ColumnarCatalog,
    decode_columnar_catalog,
    is_columnar_catalog,
)

MISSING_PACK_MESSAGE = "未安装本地诗词资料包，无法进行相似度检查。"
INVALID_CATALOG_MESSAGE = "本地诗词资料包目录格式不合法。"
EMPTY_CATALOG_MESSAGE = "本地诗词资料包中的诗词目录为空。"
UNREADABLE_PACK_MESSAGE = "本地诗词资料包无法读取，无法进行相似度检查。"
LEGACY_CATALOG_MESSAGE = "本地诗词资料包为旧格式，意象检查不可用。"


@dataclass(frozen=True)
class CatalogSource:
    """A decoded catalog plus its ``count`` normalized search texts."""

    catalog: ColumnarCatalog
    texts: tuple[str, ...]


@dataclass(frozen=True)
class LegacyCatalogRecords:
    """Record-array payload from a pre-columnar pack.

    Only the literal similarity fallback still understands this shape; the
    imagery index refuses it because it has no columnar search text to index.
    """

    records: tuple[dict[str, Any], ...]


def _read_default_catalog_payload() -> Any:
    try:
        repository = get_default_material_corpus_repository()
        path = repository.get_material_path()
    except (OSError, ValueError, MaterialCorpusError) as error:
        raise SimilarityUnavailableError(MISSING_PACK_MESSAGE) from error
    if not path.is_file():
        raise SimilarityUnavailableError(MISSING_PACK_MESSAGE)
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except OSError as error:
        raise SimilarityUnavailableError(UNREADABLE_PACK_MESSAGE) from error
    except ValueError as error:
        raise SimilarityUnavailableError(INVALID_CATALOG_MESSAGE) from error


def _legacy_records(payload: Any) -> tuple[dict[str, Any], ...]:
    records = payload
    if isinstance(records, dict):
        records = records.get("records")
    if not isinstance(records, list) or not all(
        isinstance(item, dict) for item in records
    ):
        raise SimilarityUnavailableError(INVALID_CATALOG_MESSAGE)
    if not records:
        raise SimilarityUnavailableError(EMPTY_CATALOG_MESSAGE)
    return tuple(records)


_CATALOG_LOCK = threading.Lock()
_DEFAULT_CATALOG: CatalogSource | LegacyCatalogRecords | None = None


def _read_default_catalog() -> CatalogSource | LegacyCatalogRecords:
    payload = _read_default_catalog_payload()
    if not is_columnar_catalog(payload):
        return LegacyCatalogRecords(_legacy_records(payload))
    try:
        catalog = decode_columnar_catalog(payload)
    except CatalogFormatError as error:
        raise SimilarityUnavailableError(INVALID_CATALOG_MESSAGE) from error
    if catalog.count == 0:
        raise SimilarityUnavailableError(EMPTY_CATALOG_MESSAGE)
    # The pack builder already converts ``searchText`` with OpenCC (see
    # scripts/build_local_poetry_library.py), so only separators are stripped
    # here; running t2s again would add ~20 seconds for no gain.
    return CatalogSource(
        catalog=catalog,
        texts=tuple(strip_separators(text) for text in catalog.search_texts),
    )


def load_default_catalog() -> CatalogSource | LegacyCatalogRecords:
    """Read the installed poetry catalog once, in whichever shape it has.

    Callers that need the columnar contract should use
    :func:`load_default_catalog_source`; this union exists so the literal
    similarity fallback can keep serving legacy packs without reading (and
    parsing) the same file a second time.

    Both indexes share this cache. ``lru_cache`` does not deduplicate
    concurrent misses, so a cold similarity request racing a cold imagery
    request used to decode (and keep) the 562k-line catalog twice. The
    double-checked lock below makes the first load single-flight.
    """

    global _DEFAULT_CATALOG
    installed = _DEFAULT_CATALOG
    if installed is not None:
        return installed
    with _CATALOG_LOCK:
        if _DEFAULT_CATALOG is None:
            _DEFAULT_CATALOG = _read_default_catalog()
        return _DEFAULT_CATALOG


@lru_cache(maxsize=1)
def load_default_catalog_source() -> CatalogSource:
    """Return the installed columnar catalog or raise ``SimilarityUnavailable``.

    The error messages are the ones the similarity API already publishes; the
    imagery loader translates them for its own endpoint.
    """

    installed = load_default_catalog()
    if not isinstance(installed, CatalogSource):
        raise SimilarityUnavailableError(LEGACY_CATALOG_MESSAGE)
    return installed


def clear_catalog_caches() -> None:
    """Drop the cached catalog; used by tests after changing the pack manifest."""

    global _DEFAULT_CATALOG
    with _CATALOG_LOCK:
        _DEFAULT_CATALOG = None
        load_default_catalog_source.cache_clear()
