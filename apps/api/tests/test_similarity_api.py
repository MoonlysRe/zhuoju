from __future__ import annotations

import logging
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.db.session import get_engine
from app.main import create_app
from app.services.catalog_source import clear_catalog_caches
from app.services.material_corpus import get_default_material_corpus_repository
from app.services.similarity_service import load_default_local_similarity_index

FIXTURE_MANIFEST = (
    Path(__file__).resolve().parent / "fixtures" / "poetry-pack" / "latest.json"
)


def clear_caches() -> None:
    get_engine.cache_clear()
    get_default_material_corpus_repository.cache_clear()
    clear_catalog_caches()
    load_default_local_similarity_index.cache_clear()


@pytest.fixture(autouse=True)
def isolated_environment(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    clear_caches()
    yield
    clear_caches()


def post_similarity(text: str, limit: int = 8) -> tuple[int, dict[str, object]]:
    with TestClient(create_app()) as client:
        response = client.post("/v1/similarity", json={"text": text, "limit": limit})
    return response.status_code, response.json()


def test_similarity_uses_the_bundled_columnar_catalog(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("ZHUOJU_DATA_PACK_MANIFEST", str(FIXTURE_MANIFEST))

    status, body = post_similarity("二月春风似剪刀")

    assert status == 200
    data = body["data"]
    assert isinstance(data, dict)
    matches = data["matches"]
    assert isinstance(matches, list)
    assert matches[0]["level"] == "exact"
    assert matches[0]["source"]["lineText"] == "二月春風似剪刀"
    assert matches[0]["source"]["title"] == "詠柳"
    assert matches[0]["source"]["author"] == "賀知章"
    assert matches[0]["source"]["dynasty"] == "唐"


def test_similarity_returns_503_when_no_pack_is_installed(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    # Point at a path that cannot exist instead of relying on the repository
    # default being absent: a developer may have installed the real pack there.
    monkeypatch.setenv(
        "ZHUOJU_DATA_PACK_MANIFEST",
        str(tmp_path / "no-pack" / "latest.json"),
    )

    status, body = post_similarity("二月春风似剪刀")

    assert status == 503
    error = body["error"]
    assert isinstance(error, dict)
    assert error["code"] == "SIMILARITY_INDEX_UNAVAILABLE"
    assert error["message"]


def test_similarity_returns_503_when_the_configured_manifest_is_missing(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    monkeypatch.setenv(
        "ZHUOJU_DATA_PACK_MANIFEST",
        str(tmp_path / "not-installed" / "latest.json"),
    )

    status, body = post_similarity("二月春风似剪刀")

    assert status == 503
    assert body["error"]["code"] == "SIMILARITY_INDEX_UNAVAILABLE"


def test_unavailable_similarity_does_not_log_the_query(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    caplog: pytest.LogCaptureFixture,
) -> None:
    monkeypatch.setenv(
        "ZHUOJU_DATA_PACK_MANIFEST",
        str(tmp_path / "no-pack" / "latest.json"),
    )
    caplog.set_level(logging.INFO, logger="zhuoju.api")

    post_similarity("二月春风似剪刀")

    logged = "\n".join(record.getMessage() for record in caplog.records)
    assert "二月春风似剪刀" not in logged
    assert "二月春風似剪刀" not in logged
