from __future__ import annotations

import json
from typing import Any

import pytest

from scripts.poetry_catalog import (
    CatalogEncodingError,
    decode_poetry_catalog,
    encode_poetry_catalog,
    is_columnar_catalog,
)


def material(
    identifier: str,
    text: str,
    *,
    title: str = "山居秋暝",
    search: str | None = None,
    tier: str = "secondary",
) -> dict[str, Any]:
    record: dict[str, Any] = {
        "id": identifier,
        "lineText": text,
        "title": title,
        "author": "王維",
        "dynasty": "唐",
        "lineLength": 5,
        "sourceName": "palemoky/chinese-poetry@a905560f",
        "sourceUrl": "https://example.org/tang.json",
        "sourceTier": tier,
        "dataVersion": "2026.11.22",
    }
    if search is not None:
        record["searchText"] = search
    return record


def test_encodes_and_decodes_a_columnar_catalog() -> None:
    records = [
        material("poem-a:0", "空山新雨後", search="空山新雨后"),
        material("poem-a:1", "天氣晚來秋", search="天气晚来秋"),
        material("poem-b:0", "明月松間照", title="另一首", search="明月松间照"),
    ]

    payload = encode_poetry_catalog(records, "2026.11.22")

    assert is_columnar_catalog(payload)
    assert payload["count"] == 3
    assert len(payload["sources"]) == 1
    assert len(payload["poems"]) == 2
    assert payload["columns"]["poem"] == [0, 0, 1]
    assert payload["columns"]["ref"] == ["0", "1", "0"]
    assert payload["keys"] == ["poem-a", "poem-b"]
    assert payload["columns"]["key"] == [0, 0, 1]

    restored = decode_poetry_catalog(payload)
    assert [record["id"] for record in restored] == [
        "poem-a:0",
        "poem-a:1",
        "poem-b:0",
    ]
    assert restored[0]["searchText"] == "空山新雨后"
    assert restored[2]["title"] == "另一首"
    assert restored[0]["sourceTier"] == "secondary"
    assert restored[0]["sourceUrl"] == "https://example.org/tang.json"


def test_omits_search_text_when_it_matches_the_line() -> None:
    payload = encode_poetry_catalog(
        [material("line-1", "空山新雨後", search="空山新雨後")],
        "2026.11.22",
    )

    assert payload["columns"]["search"] == [None]


def test_keeps_distinct_sources_separate() -> None:
    first = material("line-1", "空山新雨後")
    second = material("line-2", "天氣晚來秋")
    second["sourceUrl"] = "https://example.org/song.json"

    payload = encode_poetry_catalog([first, second], "2026.11.22")

    assert len(payload["sources"]) == 2
    assert payload["columns"]["poem"] == [0, 1]


def test_keeps_ids_without_a_poem_prefix_verbatim() -> None:
    payload = encode_poetry_catalog([material("line-1", "空山新雨後")], "2026.11.22")

    assert payload["columns"]["ref"] == ["line-1"]
    assert payload["columns"]["key"] == [-1]
    assert payload["keys"] == []
    assert decode_poetry_catalog(payload)[0]["id"] == "line-1"


def test_rejects_records_without_required_fields() -> None:
    broken = material("line-1", "空山新雨後")
    broken.pop("author")

    with pytest.raises(CatalogEncodingError):
        encode_poetry_catalog([broken], "2026.11.22")


def test_rejects_an_invalid_line_length() -> None:
    broken = material("line-1", "空山新雨後")
    broken["lineLength"] = 6

    with pytest.raises(CatalogEncodingError):
        encode_poetry_catalog([broken], "2026.11.22")


def test_decode_rejects_a_column_length_mismatch() -> None:
    payload = encode_poetry_catalog([material("line-1", "空山新雨後")], "2026.11.22")
    payload["columns"]["text"] = []

    with pytest.raises(CatalogEncodingError):
        decode_poetry_catalog(payload)


def test_decode_rejects_an_out_of_range_poem_index() -> None:
    payload = encode_poetry_catalog([material("line-1", "空山新雨後")], "2026.11.22")
    payload["columns"]["poem"] = [7]

    with pytest.raises(CatalogEncodingError):
        decode_poetry_catalog(payload)


def test_columnar_payload_is_much_smaller_than_records() -> None:
    records = [
        material(f"poem-{index:06d}:0", "空山新雨後", search="空山新雨后")
        for index in range(200)
    ]

    records_size = len(json.dumps({"records": records}, ensure_ascii=False).encode("utf-8"))
    columnar_size = len(
        json.dumps(encode_poetry_catalog(records, "2026.11.22"), ensure_ascii=False).encode(
            "utf-8"
        )
    )

    assert columnar_size * 2 < records_size
