from __future__ import annotations

import json
import threading
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from scripts.poetry_catalog import encode_poetry_catalog

from app.services.catalog_source import (
    EMPTY_CATALOG_MESSAGE,
    LEGACY_CATALOG_MESSAGE,
    MISSING_PACK_MESSAGE,
    CatalogSource,
    LegacyCatalogRecords,
    clear_catalog_caches,
    load_default_catalog,
    load_default_catalog_source,
)
from app.services.local_similarity_index import SimilarityUnavailableError
from app.services.material_corpus import get_default_material_corpus_repository
from app.services.similarity_service import (
    LocalPoetrySimilarityIndex,
    load_default_local_similarity_index,
)

FIXTURE_PACK = Path(__file__).resolve().parent / "fixtures" / "poetry-pack"
FIXTURE_MANIFEST = FIXTURE_PACK / "latest.json"
VERSION = "test-2026.12.08"


@pytest.fixture(autouse=True)
def isolated_catalog_cache(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.delenv("ZHUOJU_DATA_PACK_MANIFEST", raising=False)
    _clear_caches()
    yield
    _clear_caches()


def _clear_caches() -> None:
    get_default_material_corpus_repository.cache_clear()
    clear_catalog_caches()
    load_default_local_similarity_index.cache_clear()


def write_sharded_pack(root: Path, payload: Any, record_count: int) -> Path:
    catalogs_dir = root / VERSION / "catalogs"
    catalogs_dir.mkdir(parents=True)
    (catalogs_dir / "poetry.json").write_text(
        json.dumps(payload, ensure_ascii=False),
        encoding="utf-8",
    )
    manifest_path = root / "latest.json"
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
                        "recordCount": record_count,
                    }
                ],
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    return manifest_path


def test_loads_the_fixture_catalog_once(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("ZHUOJU_DATA_PACK_MANIFEST", str(FIXTURE_MANIFEST))

    source = load_default_catalog_source()

    assert isinstance(source, CatalogSource)
    assert source.catalog.count == 14
    assert len(source.texts) == source.catalog.count
    assert source.texts[12] == "孤舟蓑笠翁"
    assert source.texts[13] == "独钓寒江雪"
    # The search column is already simplified; only separators are stripped.
    assert all("，" not in text and " " not in text for text in source.texts)
    assert load_default_catalog_source() is source
    assert load_default_catalog() is source


def test_missing_pack_uses_the_published_message(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    monkeypatch.setenv(
        "ZHUOJU_DATA_PACK_MANIFEST",
        str(tmp_path / "no-pack" / "latest.json"),
    )

    with pytest.raises(SimilarityUnavailableError) as error:
        load_default_catalog_source()

    assert str(error.value) == MISSING_PACK_MESSAGE


def test_empty_columnar_catalog_is_reported_as_empty(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    payload = encode_poetry_catalog([], VERSION)
    manifest_path = write_sharded_pack(tmp_path, payload, 0)
    monkeypatch.setenv("ZHUOJU_DATA_PACK_MANIFEST", str(manifest_path))

    with pytest.raises(SimilarityUnavailableError) as error:
        load_default_catalog_source()

    assert str(error.value) == EMPTY_CATALOG_MESSAGE


def test_legacy_records_are_kept_for_the_similarity_fallback(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    payload = {"records": [{"id": "line-1", "lineText": "空山新雨後"}]}
    manifest_path = write_sharded_pack(tmp_path, payload, 1)
    monkeypatch.setenv("ZHUOJU_DATA_PACK_MANIFEST", str(manifest_path))

    installed = load_default_catalog()

    assert isinstance(installed, LegacyCatalogRecords)
    assert installed.records[0]["id"] == "line-1"
    with pytest.raises(SimilarityUnavailableError) as source_error:
        load_default_catalog_source()
    assert str(source_error.value) == LEGACY_CATALOG_MESSAGE


def test_empty_legacy_records_still_report_an_empty_catalog(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    manifest_path = write_sharded_pack(tmp_path, {"records": []}, 0)
    monkeypatch.setenv("ZHUOJU_DATA_PACK_MANIFEST", str(manifest_path))

    with pytest.raises(SimilarityUnavailableError) as error:
        load_default_catalog()

    assert str(error.value) == EMPTY_CATALOG_MESSAGE


def test_legacy_records_still_serve_the_similarity_fallback(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    payload = {
        "records": [
            {
                "id": "line-1",
                "lineText": "空山新雨後",
                "searchText": "空山新雨后",
            },
            {
                "id": "line-2",
                "lineText": "空山新雨前",
                "searchText": "空山新雨前",
            },
        ]
    }
    manifest_path = write_sharded_pack(tmp_path, payload, 2)
    monkeypatch.setenv("ZHUOJU_DATA_PACK_MANIFEST", str(manifest_path))

    index = load_default_local_similarity_index()

    assert isinstance(index, LocalPoetrySimilarityIndex)
    response = index.check("空山新雨后", 2)
    assert response.matches[0].level == "exact"
    assert response.matches[0].source.id == "line-1"


def test_concurrent_loaders_decode_the_catalog_only_once(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.services import catalog_source

    monkeypatch.setenv("ZHUOJU_DATA_PACK_MANIFEST", str(FIXTURE_MANIFEST))
    original = catalog_source.decode_columnar_catalog
    barrier = threading.Barrier(2)
    calls = 0

    def gate(payload: Any) -> Any:
        nonlocal calls
        calls += 1
        # Without a single-flight lock both callers reach this barrier; with
        # one, only the first arrives and times out after a moment.
        try:
            barrier.wait(timeout=1.0)
        except threading.BrokenBarrierError:
            pass
        return original(payload)

    monkeypatch.setattr(catalog_source, "decode_columnar_catalog", gate)
    results: list[CatalogSource | LegacyCatalogRecords] = []
    threads = [
        threading.Thread(target=lambda: results.append(load_default_catalog()))
        for _ in range(2)
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=10.0)
        assert not thread.is_alive()

    assert calls == 1
    assert len(results) == 2
    assert results[0] is results[1]
