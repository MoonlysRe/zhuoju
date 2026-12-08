"""Compact decoder for the columnar poetry catalog.

The catalog payload is shared with the web client (see
``apps/web/src/lib/data/materialColumns.ts``): one entry per line, stored in
parallel column arrays, with poem metadata and sources interned. The offline
tooling in ``scripts/poetry_catalog.py`` expands it into one dict per line,
which is appropriate for build scripts but too heavy for the API process at
562k lines. This decoder keeps the arrays flat and only materializes dicts when
a caller explicitly asks for them via :meth:`ColumnarCatalog.to_materials`.
"""

from __future__ import annotations

from array import array
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

CATALOG_FORMAT = "materials-columns-v1"

_COLUMN_NAMES = ("key", "ref", "text", "search", "poem", "length")
_LINE_LENGTHS = (5, 7)
_ID_SEPARATOR = ":"
_UINT32_LIMIT = 2**32


class CatalogFormatError(ValueError):
    """Raised when a columnar payload violates the published catalog contract."""


def is_columnar_catalog(payload: Any) -> bool:
    return isinstance(payload, dict) and payload.get("format") == CATALOG_FORMAT


def _require_count(payload: dict[str, Any]) -> int:
    count = payload.get("count")
    if isinstance(count, bool) or not isinstance(count, int) or count < 0:
        raise CatalogFormatError("catalog count is invalid")
    if count >= _UINT32_LIMIT:
        raise CatalogFormatError("catalog count is too large")
    return count


def _require_columns(payload: dict[str, Any], count: int) -> dict[str, list[Any]]:
    columns = payload.get("columns")
    if not isinstance(columns, dict):
        raise CatalogFormatError("catalog is missing its columns")
    checked: dict[str, list[Any]] = {}
    for name in _COLUMN_NAMES:
        values = columns.get(name)
        if not isinstance(values, list) or len(values) != count:
            raise CatalogFormatError(f"catalog column {name} has an invalid length")
        checked[name] = values
    return checked


def _require_string_list(value: Any, label: str) -> list[str]:
    if not isinstance(value, list) or not all(isinstance(item, str) for item in value):
        raise CatalogFormatError(f"catalog {label} must be an array of strings")
    return value


def _require_index_values(
    values: list[Any],
    *,
    label: str,
    minimum: int,
    maximum: int,
) -> list[int]:
    for value in values:
        if (
            isinstance(value, bool)
            or not isinstance(value, int)
            or not minimum <= value <= maximum
        ):
            raise CatalogFormatError(f"catalog {label} index is out of range")
    return values


def _require_line_lengths(values: list[Any]) -> list[int]:
    for value in values:
        if isinstance(value, bool) or value not in _LINE_LENGTHS:
            raise CatalogFormatError("catalog line length is invalid")
    return values


def _to_array(values: list[int], typecode: str, label: str) -> array[int]:
    try:
        return array(typecode, values)
    except (OverflowError, TypeError) as error:
        raise CatalogFormatError(f"catalog {label} value is out of range") from error


def _require_poems(
    payload: dict[str, Any],
    source_count: int,
) -> tuple[dict[str, Any], ...]:
    poems = payload.get("poems")
    if not isinstance(poems, list) or not all(isinstance(poem, dict) for poem in poems):
        raise CatalogFormatError("catalog poems must be an array of objects")
    for poem in poems:
        source_position = poem.get("source")
        if (
            isinstance(source_position, bool)
            or not isinstance(source_position, int)
            or not 0 <= source_position < source_count
        ):
            raise CatalogFormatError("catalog source index is out of range")
    return tuple(poems)


def _require_sources(payload: dict[str, Any]) -> tuple[dict[str, Any], ...]:
    sources = payload.get("sources")
    if not isinstance(sources, list) or not all(
        isinstance(source, dict) for source in sources
    ):
        raise CatalogFormatError("catalog sources must be an array of objects")
    return tuple(sources)


def _require_version(payload: dict[str, Any]) -> str:
    version = payload.get("version")
    if version is None:
        return ""
    if not isinstance(version, str):
        raise CatalogFormatError("catalog version is invalid")
    return version


def _resolve_search_texts(column: list[Any], line_texts: Sequence[str]) -> list[str]:
    resolved: list[str] = []
    for value, text in zip(column, line_texts, strict=True):
        if value is None:
            resolved.append(text)
        elif isinstance(value, str):
            resolved.append(value)
        else:
            raise CatalogFormatError("catalog search column is invalid")
    return resolved


@dataclass(frozen=True)
class ColumnarCatalog:
    """Flat, decoded view over a ``materials-columns-v1`` payload.

    Text columns keep one Python string per line (shared with the parsed JSON
    payload); index columns use :mod:`array` so 562k lines cost a few megabytes
    per column instead of one tuple slot each.
    """

    version: str
    count: int
    line_texts: tuple[str, ...]
    search_texts: tuple[str, ...]
    keys: tuple[str, ...]
    refs: tuple[str, ...]
    key_positions: array[int]
    poem_positions: array[int]
    line_lengths: array[int]
    sources: tuple[dict[str, Any], ...]
    poems: tuple[dict[str, Any], ...]

    def material_id_at(self, index: int) -> str:
        key_position = self.key_positions[index]
        reference = self.refs[index]
        # An empty key means "this id has no poem prefix"; mirror the reference
        # decoder in scripts/poetry_catalog.py, which tests truthiness.
        if key_position < 0 or not self.keys[key_position]:
            return reference
        return f"{self.keys[key_position]}{_ID_SEPARATOR}{reference}"

    def poem_at(self, index: int) -> dict[str, Any]:
        return self.poems[self.poem_positions[index]]

    def source_at(self, index: int) -> dict[str, Any]:
        return self.sources[self.poem_at(index)["source"]]

    def to_materials(self) -> list[dict[str, Any]]:
        """Expand to material records for compatibility with existing callers."""

        materials: list[dict[str, Any]] = []
        for index in range(self.count):
            poem = self.poem_at(index)
            source = self.source_at(index)
            materials.append(
                {
                    "id": self.material_id_at(index),
                    "lineText": self.line_texts[index],
                    "searchText": self.search_texts[index],
                    "title": poem.get("title", ""),
                    "author": poem.get("author", ""),
                    "dynasty": poem.get("dynasty", ""),
                    "lineLength": self.line_lengths[index],
                    "sourceName": source.get("name", ""),
                    "sourceUrl": source.get("url", ""),
                    "sourceTier": source.get("tier", "secondary"),
                    "dataVersion": source.get("dataVersion", ""),
                }
            )
        return materials


def decode_columnar_catalog(payload: Any) -> ColumnarCatalog:
    """Validate and flatten a columnar catalog payload.

    Raises :class:`CatalogFormatError` for any payload that does not follow the
    contract published by ``scripts.poetry_catalog.encode_poetry_catalog``.
    """

    if not is_columnar_catalog(payload):
        raise CatalogFormatError("payload is not a columnar catalog")
    count = _require_count(payload)
    columns = _require_columns(payload, count)
    sources = _require_sources(payload)
    poems = _require_poems(payload, len(sources))
    keys = tuple(_require_string_list(payload.get("keys"), "keys"))
    refs = tuple(_require_string_list(columns["ref"], "ref"))
    line_texts = tuple(_require_string_list(columns["text"], "text"))
    search_texts = tuple(_resolve_search_texts(columns["search"], line_texts))

    key_values = _require_index_values(
        columns["key"],
        label="key",
        minimum=-1,
        maximum=len(keys) - 1,
    )
    poem_values = _require_index_values(
        columns["poem"],
        label="poem",
        minimum=0,
        maximum=len(poems) - 1,
    )
    length_values = _require_line_lengths(columns["length"])

    return ColumnarCatalog(
        version=_require_version(payload),
        count=count,
        line_texts=line_texts,
        search_texts=search_texts,
        keys=keys,
        refs=refs,
        key_positions=_to_array(key_values, "i", "key"),
        poem_positions=_to_array(poem_values, "I", "poem"),
        line_lengths=_to_array(length_values, "I", "line length"),
        sources=sources,
        poems=poems,
    )
