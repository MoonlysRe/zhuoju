from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

import pytest
from scripts.poetry_catalog import decode_poetry_catalog, encode_poetry_catalog

from app.services.poetry_catalog import (
    CATALOG_FORMAT,
    CatalogFormatError,
    decode_columnar_catalog,
    is_columnar_catalog,
)

FIXTURE_CATALOG = (
    Path(__file__).resolve().parent
    / "fixtures"
    / "poetry-pack"
    / "test-2026.12.08"
    / "catalogs"
    / "poetry.json"
)


def material(
    identifier: str,
    text: str,
    *,
    title: str = "詠柳",
    search: str | None = None,
    line_length: int = 7,
    source_name: str = "palemoky/chinese-poetry@a905560",
    source_url: str = "https://example.org/tang.json",
) -> dict[str, Any]:
    record: dict[str, Any] = {
        "id": identifier,
        "lineText": text,
        "title": title,
        "author": "賀知章",
        "dynasty": "唐",
        "lineLength": line_length,
        "sourceName": source_name,
        "sourceUrl": source_url,
        "sourceTier": "secondary",
        "dataVersion": "test-2026.12.08",
    }
    if search is not None:
        record["searchText"] = search
    return record


def payload_with_records() -> dict[str, Any]:
    return encode_poetry_catalog(
        [
            material("poem-yongliu:0", "不知細葉誰裁出", search="不知细叶谁裁出"),
            material("poem-yongliu:1", "二月春風似剪刀", search="二月春风似剪刀"),
            material("poem-jingyesi:0", "床前明月光", title="靜夜思", line_length=5),
        ],
        "test-2026.12.08",
    )


def test_is_columnar_catalog_detects_the_columnar_format() -> None:
    assert is_columnar_catalog({"format": CATALOG_FORMAT})
    assert not is_columnar_catalog({"format": "records"})
    assert not is_columnar_catalog({"records": []})
    assert not is_columnar_catalog([])


def test_decodes_the_columnar_columns_and_material_ids() -> None:
    catalog = decode_columnar_catalog(payload_with_records())

    assert catalog.version == "test-2026.12.08"
    assert catalog.count == 3
    assert catalog.line_texts[1] == "二月春風似剪刀"
    assert catalog.search_texts[1] == "二月春风似剪刀"
    assert catalog.material_id_at(0) == "poem-yongliu:0"
    assert catalog.material_id_at(2) == "poem-jingyesi:0"
    assert catalog.poem_at(1)["title"] == "詠柳"
    assert catalog.source_at(1)["name"] == "palemoky/chinese-poetry@a905560"
    assert list(catalog.key_positions) == [0, 0, 1]
    assert list(catalog.poem_positions) == [0, 0, 1]
    assert list(catalog.line_lengths) == [7, 7, 5]


def test_to_materials_matches_the_reference_decoder_on_the_fixture() -> None:
    fixture: dict[str, Any] = json.loads(FIXTURE_CATALOG.read_text(encoding="utf-8"))

    catalog = decode_columnar_catalog(fixture)

    assert catalog.count == 14
    assert catalog.to_materials() == decode_poetry_catalog(fixture)


def test_matches_the_reference_decoder() -> None:
    payload = payload_with_records()

    catalog = decode_columnar_catalog(payload)
    reference = decode_poetry_catalog(payload)

    assert [record["id"] for record in catalog.to_materials()] == [
        record["id"] for record in reference
    ]
    assert [record["lineText"] for record in catalog.to_materials()] == [
        record["lineText"] for record in reference
    ]
    for record, expected in zip(catalog.to_materials(), reference, strict=True):
        assert record["title"] == expected["title"]
        assert record["author"] == expected["author"]
        assert record["dynasty"] == expected["dynasty"]
        assert record["searchText"] == expected["searchText"]
        assert record["lineLength"] == expected["lineLength"]
        assert record["sourceName"] == expected["sourceName"]
        assert record["sourceUrl"] == expected["sourceUrl"]
        assert record["sourceTier"] == expected["sourceTier"]
        assert record["dataVersion"] == expected["dataVersion"]


def test_key_minus_one_keeps_the_reference_as_the_id() -> None:
    catalog = decode_columnar_catalog(
        encode_poetry_catalog(
            [material("line-1", "空山新雨後", title="山居秋暝")],
            "test-2026.12.08",
        )
    )

    assert list(catalog.key_positions) == [-1]
    assert catalog.material_id_at(0) == "line-1"


def test_search_text_falls_back_to_the_line_text() -> None:
    catalog = decode_columnar_catalog(
        encode_poetry_catalog(
            [material("line-1", "空山新雨後", search="空山新雨後")],
            "test-2026.12.08",
        )
    )

    assert catalog.search_texts[0] == "空山新雨後"


def test_decodes_an_empty_catalog() -> None:
    catalog = decode_columnar_catalog(encode_poetry_catalog([], "test-2026.12.08"))

    assert catalog.count == 0
    assert catalog.to_materials() == []
    assert catalog.line_texts == ()


def test_rejects_a_payload_that_is_not_columnar() -> None:
    with pytest.raises(CatalogFormatError):
        decode_columnar_catalog({"records": []})  # type: ignore[arg-type]


def test_rejects_a_count_that_does_not_match_the_columns() -> None:
    payload = payload_with_records()
    payload["count"] = 4

    with pytest.raises(CatalogFormatError):
        decode_columnar_catalog(payload)


def test_rejects_a_column_with_a_different_length() -> None:
    payload = payload_with_records()
    payload["columns"]["text"] = payload["columns"]["text"][:-1]

    with pytest.raises(CatalogFormatError):
        decode_columnar_catalog(payload)


def test_rejects_a_bool_count() -> None:
    payload = payload_with_records()
    payload["count"] = True

    with pytest.raises(CatalogFormatError):
        decode_columnar_catalog(payload)


def test_rejects_a_negative_count() -> None:
    payload = payload_with_records()
    payload["count"] = -1

    with pytest.raises(CatalogFormatError):
        decode_columnar_catalog(payload)


def test_rejects_an_out_of_range_key_position() -> None:
    payload = payload_with_records()
    payload["columns"]["key"][0] = len(payload["keys"])

    with pytest.raises(CatalogFormatError):
        decode_columnar_catalog(payload)


def test_rejects_an_out_of_range_poem_position() -> None:
    payload = payload_with_records()
    payload["columns"]["poem"][0] = len(payload["poems"])

    with pytest.raises(CatalogFormatError):
        decode_columnar_catalog(payload)


def test_rejects_an_out_of_range_source_position() -> None:
    payload = payload_with_records()
    payload["poems"][0]["source"] = len(payload["sources"])

    with pytest.raises(CatalogFormatError):
        decode_columnar_catalog(payload)


@pytest.mark.parametrize("line_length", [4, 6, 8, "7", None])
def test_rejects_an_invalid_line_length(line_length: object) -> None:
    payload = payload_with_records()
    payload["columns"]["length"][0] = line_length

    with pytest.raises(CatalogFormatError):
        decode_columnar_catalog(payload)


def test_rejects_a_missing_column() -> None:
    payload = copy.deepcopy(payload_with_records())
    del payload["columns"]["search"]

    with pytest.raises(CatalogFormatError):
        decode_columnar_catalog(payload)
