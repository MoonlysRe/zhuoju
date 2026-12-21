from __future__ import annotations

import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from scripts.poetry_catalog import encode_poetry_catalog

from app.services.catalog_source import (
    CatalogSource,
    clear_catalog_caches,
)
from app.services.imagery_index import (
    ImageryIndex,
    ImageryUnavailableError,
    clear_imagery_index_cache,
    load_default_imagery_index,
)
from app.services.local_similarity_index import strip_separators
from app.services.material_corpus import get_default_material_corpus_repository
from app.services.poetry_catalog import decode_columnar_catalog

FIXTURE_PACK = Path(__file__).resolve().parent / "fixtures" / "poetry-pack"
FIXTURE_MANIFEST = FIXTURE_PACK / "latest.json"
FIXTURE_CATALOG = (
    FIXTURE_PACK / "test-2026.12.08" / "catalogs" / "poetry.json"
)
VERSION = "test-2026.12.08"

JIANGXUE_LINES = {"孤舟蓑笠翁", "独钓寒江雪"}


def source_from_payload(payload: Any) -> CatalogSource:
    catalog = decode_columnar_catalog(payload)
    return CatalogSource(
        catalog,
        tuple(strip_separators(text) for text in catalog.search_texts),
    )


def fixture_source() -> CatalogSource:
    return source_from_payload(
        json.loads(FIXTURE_CATALOG.read_text(encoding="utf-8"))
    )


def material(
    identifier: str,
    text: str,
    *,
    title: str = "江雪",
    author: str = "柳宗元",
) -> dict[str, Any]:
    return {
        "id": identifier,
        "lineText": text,
        "searchText": text,
        "title": title,
        "author": author,
        "dynasty": "唐",
        "lineLength": 5,
        "sourceName": "palemoky/chinese-poetry@a905560",
        "sourceUrl": "https://example.test/poetry",
        "sourceTier": "secondary",
        "dataVersion": VERSION,
    }


def synthetic_index(materials: list[dict[str, Any]]) -> ImageryIndex:
    return ImageryIndex(
        source_from_payload(encode_poetry_catalog(materials, VERSION))
    )


@pytest.fixture(autouse=True)
def isolated_pack(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setenv("ZHUOJU_DATA_PACK_MANIFEST", str(FIXTURE_MANIFEST))
    _clear_caches()
    yield
    _clear_caches()


def _clear_caches() -> None:
    get_default_material_corpus_repository.cache_clear()
    clear_catalog_caches()
    clear_imagery_index_cache()


def test_finds_the_jiangxue_poem_for_a_snowy_river_scene() -> None:
    index = ImageryIndex(fixture_source())

    result = index.check("江天暮雪压孤篷", 6)

    # 孤篷 is an alias of 孤舟, and both that boat and 雪 are query images.
    assert ("雪", "天象") in result.terms
    assert ("孤舟", "器用") in result.terms
    assert result.moods == ("孤寂",)
    assert result.hits

    shared_terms = {
        index.source.texts[hit.line_index]: set(hit.shared_terms)
        for hit in result.hits
    }
    jiangxue = {
        text: terms for text, terms in shared_terms.items() if text in JIANGXUE_LINES
    }
    assert jiangxue, shared_terms
    # The 14-line fixture cannot produce a single hit that shares both 雪 and
    # 孤舟/寒江 (they sit on different lines of 《江雪》), so the poem's hits
    # together must explain both images.
    union = set().union(*jiangxue.values())
    assert "雪" in union
    assert {"孤舟", "寒江"} & union
    assert all(hit.score <= 1.0 for hit in result.hits)


def test_excludes_the_query_line_itself() -> None:
    index = ImageryIndex(fixture_source())

    result = index.check("独钓寒江雪", 6)

    assert all(
        index.source.texts[hit.line_index] != "独钓寒江雪" for hit in result.hits
    )


def test_traditional_queries_are_normalized_like_simplified_ones() -> None:
    index = ImageryIndex(fixture_source())

    simplified = index.check("江天暮雪压孤篷", 6)
    traditional = index.check("江天暮雪壓孤篷", 6)

    assert traditional.terms == simplified.terms
    assert [hit.line_index for hit in traditional.hits] == [
        hit.line_index for hit in simplified.hits
    ]


def test_a_common_wind_term_does_not_flood_the_results() -> None:
    wind_only = [
        "风急天高猿啸哀",
        "风劲角弓鸣",
        "风翻白浪花千片",
        "风过野田禾黍香",
        "风卷黄沙暗",
        "风摧古木寒",
    ]
    wind_and_willow = ["风吹柳花满店香", "风暖柳丝垂"]
    materials = [
        material(f"poem-wind:{position}", text)
        for position, text in enumerate(wind_only)
    ]
    materials.extend(
        material(f"poem-willow:{position}", text)
        for position, text in enumerate(wind_and_willow)
    )
    index = synthetic_index(materials)

    result = index.check("风柳", 6)

    assert {index.source.texts[hit.line_index] for hit in result.hits} == set(
        wind_and_willow
    )
    for hit in result.hits:
        # The generic 风 alone is common here, so only lines that also carry
        # 柳 qualify; the result is not filled with one-category wind lines.
        assert "风" in hit.shared_terms
        assert "柳" in hit.shared_terms
        assert set(hit.shared_categories) == {"天象", "草木"}


def test_one_poem_contributes_at_most_two_lines() -> None:
    materials = [
        material("poem-a:0", "江雪寒江雪"),
        material("poem-a:1", "江雪满江天"),
        material("poem-a:2", "江雪照孤舟"),
        # Same title, author, dynasty and source: the catalog interns their
        # metadata into one poem position, but the material ids are different
        # poems and must each keep their own two-line allowance.
        material("poem-b:0", "江雪满江天"),
    ]
    index = synthetic_index(materials)
    assert len(set(index.source.catalog.poem_positions)) == 1

    result = index.check("江雪", 6)

    assert len(result.hits) == 3
    prefixes = [
        index.source.catalog.material_id_at(hit.line_index).rpartition(":")[0]
        for hit in result.hits
    ]
    assert prefixes.count("poem-a") == 2
    assert prefixes.count("poem-b") == 1


def test_limit_truncates_the_hits() -> None:
    index = synthetic_index(
        [
            material("poem-a:0", "江雪满江天"),
            material("poem-a:1", "江雪照寒江"),
            material("poem-b:0", "江雪满江天", title="山居秋暝", author="王维"),
        ]
    )

    result = index.check("江雪", 1)

    assert len(result.hits) == 1


def test_a_query_without_imagery_terms_returns_an_empty_result() -> None:
    index = ImageryIndex(fixture_source())

    result = index.check("abcdef", 6)

    assert result.terms == ()
    assert result.moods == ()
    assert result.hits == ()


def test_an_empty_catalog_is_unavailable() -> None:
    source = source_from_payload(encode_poetry_catalog([], VERSION))

    with pytest.raises(ImageryUnavailableError, match="诗词目录为空"):
        ImageryIndex(source)


def test_default_index_reads_the_configured_pack() -> None:
    index = load_default_imagery_index()

    assert index.source.catalog.count == 14
    assert load_default_imagery_index() is index
    assert index.check("江天暮雪压孤篷", 6).hits


def test_default_index_reports_a_missing_pack(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    monkeypatch.setenv(
        "ZHUOJU_DATA_PACK_MANIFEST",
        str(tmp_path / "no-pack" / "latest.json"),
    )
    _clear_caches()

    with pytest.raises(ImageryUnavailableError) as error:
        load_default_imagery_index()

    assert str(error.value)


def test_default_index_rejects_a_legacy_pack(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    catalogs_dir = tmp_path / VERSION / "catalogs"
    catalogs_dir.mkdir(parents=True)
    (catalogs_dir / "poetry.json").write_text(
        json.dumps(
            {"records": [{"id": "line-1", "lineText": "空山新雨後"}]},
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    manifest_path = tmp_path / "latest.json"
    manifest_path.write_text(
        json.dumps(
            {
                "version": VERSION,
                "format": "sharded-v1",
                "totalSize": 1,
                "catalogs": [
                    {
                        "kind": "poetry",
                        "path": "catalogs/poetry.json",
                        "recordCount": 1,
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setenv("ZHUOJU_DATA_PACK_MANIFEST", str(manifest_path))
    _clear_caches()

    with pytest.raises(ImageryUnavailableError, match="旧格式"):
        load_default_imagery_index()
