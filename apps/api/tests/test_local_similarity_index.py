from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest
from scripts.poetry_catalog import encode_poetry_catalog

from app.schemas.similarity import SimilarityRequest
from app.services.local_similarity_index import CatalogSimilarityIndex
from app.services.poetry_catalog import decode_columnar_catalog
from app.services.similarity_service import (
    LocalPoetrySimilarityIndex,
    SimilarityService,
    SimilarityUnavailableError,
)

FIXTURE_CATALOG = (
    Path(__file__).resolve().parent
    / "fixtures"
    / "poetry-pack"
    / "test-2026.12.08"
    / "catalogs"
    / "poetry.json"
)

MATERIALS = [
    {
        "id": "line-1",
        "lineText": "不知細葉誰裁出",
        "searchText": "不知细叶谁裁出",
        "title": "詠柳",
        "author": "賀知章",
        "dynasty": "唐",
        "sourceName": "palemoky/chinese-poetry@fixed",
        "sourceUrl": "https://example.test/line-1",
    },
    {
        "id": "line-2",
        "lineText": "二月春風似剪刀",
        "searchText": "二月春风似剪刀",
        "title": "詠柳",
        "author": "賀知章",
        "dynasty": "唐",
        "sourceName": "palemoky/chinese-poetry@fixed",
        "sourceUrl": "https://example.test/line-2",
    },
    {
        "id": "line-3",
        "lineText": "空山新雨後",
        "searchText": "空山新雨后",
        "title": "山居秋暝",
        "author": "王維",
        "dynasty": "唐",
        "sourceName": "palemoky/chinese-poetry@fixed",
        "sourceUrl": "https://example.test/line-3",
    },
]


def unavailable_engine():
    raise RuntimeError("DATABASE_URL is not configured.")


async def test_local_similarity_uses_simplified_queries_and_returns_sources() -> None:
    index = LocalPoetrySimilarityIndex(MATERIALS)


    service = SimilarityService(
        local_index=index,
        engine_factory=unavailable_engine,
    )
    response = await service.check(
        SimilarityRequest(text="不知细叶谁裁出", limit=8)
    )

    assert response.matches[0].level == "exact"
    assert response.matches[0].source.lineText == "不知細葉誰裁出"
    assert response.matches[0].source.sourceName == "palemoky/chinese-poetry@fixed"


async def test_local_similarity_finds_simplified_near_match() -> None:
    service = SimilarityService(
        local_index=LocalPoetrySimilarityIndex(MATERIALS), engine_factory=unavailable_engine
    )
    response = await service.check(SimilarityRequest(text="二月春风似剪裁", limit=8))

    assert response.matches[0].level == "one_char"
    assert response.matches[0].source.lineText == "二月春風似剪刀"


def load_fixture_catalog() -> Any:
    payload = json.loads(FIXTURE_CATALOG.read_text(encoding="utf-8"))
    return decode_columnar_catalog(payload)


def columnar_material(identifier: str, text: str, search: str) -> dict[str, Any]:
    return {
        "id": identifier,
        "lineText": text,
        "searchText": search,
        "title": "詠柳",
        "author": "賀知章",
        "dynasty": "唐",
        "lineLength": 7,
        "sourceName": "palemoky/chinese-poetry@a905560",
        "sourceUrl": "https://example.test/poetry",
    }


def test_columnar_index_matches_the_yongliu_line_exactly() -> None:
    index = CatalogSimilarityIndex.from_catalog(load_fixture_catalog())

    response = index.check("二月春风似剪刀", 8)

    assert response.matches[0].level == "exact"
    assert response.matches[0].source.lineText == "二月春風似剪刀"
    assert response.matches[0].source.title == "詠柳"
    assert response.matches[0].source.author == "賀知章"
    assert response.matches[0].source.dynasty == "唐"
    assert response.matches[0].source.sourceName == "palemoky/chinese-poetry@a905560"
    assert response.matches[0].source.sourceUrl == (
        "https://github.com/palemoky/chinese-poetry/tree/"
        "a905560ff0655b5464debd688d3830722cf080d1"
    )


def test_columnar_index_finds_a_one_character_difference() -> None:
    index = CatalogSimilarityIndex.from_catalog(load_fixture_catalog())

    response = index.check("二月春风似剪裁", 8)

    assert response.matches[0].level == "one_char"
    assert response.matches[0].source.lineText == "二月春風似剪刀"


def test_columnar_index_does_not_match_unrelated_text() -> None:
    index = CatalogSimilarityIndex.from_catalog(load_fixture_catalog())

    response = index.check("大漠孤烟直", 8)

    assert response.matches == []


def test_columnar_index_respects_the_limit() -> None:
    payload = encode_poetry_catalog(
        [
            columnar_material("poem-a:0", "二月春風似剪刀", "二月春风似剪刀"),
            columnar_material("poem-a:1", "二月春風似剪裁", "二月春风似剪裁"),
            columnar_material("poem-a:2", "二月春風似剪衣", "二月春风似剪衣"),
        ],
        "test-2026.12.08",
    )
    index = CatalogSimilarityIndex.from_catalog(decode_columnar_catalog(payload))

    response = index.check("二月春风似剪刀", 2)

    assert len(response.matches) == 2
    assert response.matches[0].level == "exact"
    assert response.matches[1].level == "one_char"


def test_columnar_index_normalizes_traditional_queries() -> None:
    index = CatalogSimilarityIndex.from_catalog(load_fixture_catalog())

    response = index.check("不知細葉誰裁出", 8)

    assert response.matches[0].level == "exact"
    assert response.matches[0].source.lineText == "不知細葉誰裁出"


def test_columnar_index_rejects_an_empty_catalog() -> None:
    empty_catalog = decode_columnar_catalog(encode_poetry_catalog([], "test-2026.12.08"))

    with pytest.raises(SimilarityUnavailableError):
        CatalogSimilarityIndex.from_catalog(empty_catalog)
