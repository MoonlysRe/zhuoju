"""Columnar poetry catalog encoding.

The catalog is the only poetry payload the browser downloads to browse and
search the library. Encoding it column-wise, with sources and poem metadata
interned, removes the per-record duplication that made the old
``{"records": [...]}`` shape 278 MB for 562k lines.

Both the pack builder and the in-place migration script import this module so
there is exactly one encoder.
"""

from __future__ import annotations

from typing import Any

CATALOG_FORMAT = "materials-columns-v1"

_REQUIRED_TEXT_FIELDS = ("id", "lineText", "title", "author", "dynasty")
_COLUMN_NAMES = ("key", "ref", "text", "search", "poem", "length")
_ID_SEPARATOR = ":"


class CatalogEncodingError(RuntimeError):
    pass


def is_columnar_catalog(payload: Any) -> bool:
    return isinstance(payload, dict) and payload.get("format") == CATALOG_FORMAT


def encode_poetry_catalog(
    materials: list[dict[str, Any]],
    version: str,
) -> dict[str, Any]:
    if not isinstance(version, str) or not version:
        raise CatalogEncodingError("catalog version is required")

    sources: list[dict[str, str]] = []
    source_index: dict[tuple[str, str, str, str], int] = {}
    keys: list[str] = []
    key_index: dict[str, int] = {}
    poems: list[dict[str, Any]] = []
    poem_index: dict[tuple[str, str, str, int], int] = {}
    columns: dict[str, list[Any]] = {name: [] for name in _COLUMN_NAMES}

    for material in materials:
        for field in _REQUIRED_TEXT_FIELDS:
            value = material.get(field)
            if not isinstance(value, str) or not value:
                raise CatalogEncodingError(f"material is missing {field}")
        line_length = material.get("lineLength")
        if isinstance(line_length, bool) or line_length not in (5, 7):
            raise CatalogEncodingError("material has an invalid lineLength")

        source_key = (
            str(material.get("sourceName") or ""),
            str(material.get("sourceUrl") or ""),
            str(material.get("sourceTier") or "secondary"),
            str(material.get("dataVersion") or version),
        )
        source_position = source_index.get(source_key)
        if source_position is None:
            source_position = len(sources)
            source_index[source_key] = source_position
            sources.append(
                {
                    "name": source_key[0],
                    "url": source_key[1],
                    "tier": source_key[2],
                    "dataVersion": source_key[3],
                }
            )

        identifier = str(material["id"])
        poem_prefix, separator, reference = identifier.rpartition(_ID_SEPARATOR)
        if not separator:
            # Ids without a poem prefix are stored verbatim; interning is an
            # optimisation, never a requirement on the data.
            poem_prefix, reference = "", identifier
        if poem_prefix:
            key_position = key_index.get(poem_prefix)
            if key_position is None:
                key_position = len(keys)
                key_index[poem_prefix] = key_position
                keys.append(poem_prefix)
        else:
            key_position = -1
        poem_key = (
            str(material["title"]),
            str(material["author"]),
            str(material["dynasty"]),
            source_position,
        )
        poem_position = poem_index.get(poem_key)
        if poem_position is None:
            poem_position = len(poems)
            poem_index[poem_key] = poem_position
            poems.append(
                {
                    "title": poem_key[0],
                    "author": poem_key[1],
                    "dynasty": poem_key[2],
                    "source": source_position,
                }
            )

        text = str(material["lineText"])
        search = material.get("searchText")
        columns["key"].append(key_position)
        columns["ref"].append(reference)
        columns["text"].append(text)
        columns["search"].append(
            str(search) if isinstance(search, str) and search and search != text else None
        )
        columns["poem"].append(poem_position)
        columns["length"].append(line_length)

    return {
        "format": CATALOG_FORMAT,
        "version": version,
        "count": len(materials),
        "sources": sources,
        "keys": keys,
        "poems": poems,
        "columns": columns,
    }


def _material_id(prefix: str, reference: Any) -> str:
    if prefix:
        return f"{prefix}{_ID_SEPARATOR}{reference}"
    return str(reference)


def decode_poetry_catalog(payload: dict[str, Any]) -> list[dict[str, Any]]:
    """Expand a columnar catalog back into material records.

    Used by tests and by any Python consumer that still expects records; the
    browser expands the payload in TypeScript instead.
    """

    if not is_columnar_catalog(payload):
        raise CatalogEncodingError("payload is not a columnar catalog")
    count = payload.get("count")
    columns = payload.get("columns")
    sources = payload.get("sources")
    keys = payload.get("keys")
    poems = payload.get("poems")
    if not isinstance(count, int) or isinstance(count, bool) or count < 0:
        raise CatalogEncodingError("catalog count is invalid")
    if (
        not isinstance(columns, dict)
        or not isinstance(sources, list)
        or not isinstance(keys, list)
        or not isinstance(poems, list)
    ):
        raise CatalogEncodingError("catalog is missing columns, sources, keys or poems")
    for name in _COLUMN_NAMES:
        values = columns.get(name)
        if not isinstance(values, list) or len(values) != count:
            raise CatalogEncodingError(f"catalog column {name} has an invalid length")

    records: list[dict[str, Any]] = []
    for index in range(count):
        poem_position = columns["poem"][index]
        if (
            not isinstance(poem_position, int)
            or isinstance(poem_position, bool)
            or not 0 <= poem_position < len(poems)
        ):
            raise CatalogEncodingError("catalog poem index is out of range")
        poem = poems[poem_position]
        source_position = poem.get("source") if isinstance(poem, dict) else None
        if (
            not isinstance(source_position, int)
            or isinstance(source_position, bool)
            or not 0 <= source_position < len(sources)
        ):
            raise CatalogEncodingError("catalog source index is out of range")
        source = sources[source_position]
        text = columns["text"][index]
        search = columns["search"][index]
        key_position = columns["key"][index]
        if (
            not isinstance(key_position, int)
            or isinstance(key_position, bool)
            or not -1 <= key_position < len(keys)
        ):
            raise CatalogEncodingError("catalog key index is out of range")
        records.append(
            {
                "id": _material_id(
                    keys[key_position] if key_position >= 0 else "",
                    columns["ref"][index],
                ),
                "lineText": text,
                "searchText": search if isinstance(search, str) else text,
                "title": poem.get("title", ""),
                "author": poem.get("author", ""),
                "dynasty": poem.get("dynasty", ""),
                "lineLength": columns["length"][index],
                "sourceName": source.get("name", ""),
                "sourceUrl": source.get("url", ""),
                "sourceTier": source.get("tier", "secondary"),
                "dataVersion": source.get("dataVersion", ""),
            }
        )
    return records
