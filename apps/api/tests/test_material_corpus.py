import json
from pathlib import Path

import pytest
from scripts.poetry_catalog import encode_poetry_catalog

from app.services.material_corpus import (
    MaterialCorpusError,
    MaterialCorpusRepository,
    get_default_material_corpus_repository,
)

FIXTURE_PACK = Path(__file__).resolve().parent / "fixtures" / "poetry-pack"


def write_corpus(root: Path) -> MaterialCorpusRepository:
    version = "test-version"
    pack_dir = root / version
    pack_dir.mkdir(parents=True)
    materials = [
        {
            "id": "line-1",
            "lineText": "空山新雨後",
            "title": "山居秋暝",
            "author": "王維",
            "dynasty": "唐",
            "sourceName": "test-pack",
        }
    ]
    (pack_dir / "materials.json").write_text(
        json.dumps(materials),
        encoding="utf-8",
    )
    manifest_path = root / "latest.json"
    manifest_path.write_text(
        json.dumps(
            {
                "version": version,
                "totalSize": 42,
                "files": [{"path": "materials.json"}],
            }
        ),
        encoding="utf-8",
    )
    return MaterialCorpusRepository(manifest_path)


def write_sharded_corpus(root: Path) -> MaterialCorpusRepository:
    # Sharded payloads live under <manifest dir>/<version>/, like the files the
    # web client fetches from /data-packs/<version>/...
    catalogs_dir = root / "2026.11.22" / "catalogs"
    catalogs_dir.mkdir(parents=True)
    (catalogs_dir / "poetry.json").write_text(
        json.dumps(
            {
                "records": [
                    {
                        "id": "line-1",
                        "lineText": "空山新雨後",
                        "sourceTier": "secondary",
                    }
                ]
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    (catalogs_dir / "allusions.json").write_text(
        json.dumps({"records": [{"id": "allusion-1"}]}, ensure_ascii=False),
        encoding="utf-8",
    )
    manifest_path = root / "latest.json"
    manifest_path.write_text(
        json.dumps(
            {
                "version": "2026.11.22",
                "format": "sharded-v1",
                "schemaVersion": 2,
                "totalSize": 4096,
                "catalogs": [
                    {
                        "kind": "poetry",
                        "path": "catalogs/poetry.json",
                        "recordCount": 1,
                    },
                    {
                        "kind": "allusions",
                        "path": "catalogs/allusions.json",
                        "recordCount": 1,
                    },
                ],
            }
        ),
        encoding="utf-8",
    )
    return MaterialCorpusRepository(manifest_path)


def test_material_corpus_repository_resolves_manifest_files(
    tmp_path: Path,
) -> None:
    repository = write_corpus(tmp_path)

    assert repository.get_manifest()["version"] == "test-version"
    assert repository.get_pack().format == "legacy-single-file"
    assert repository.get_material_path().name == "materials.json"
    assert repository.load_materials()[0]["id"] == "line-1"
    assert repository.public_summary()["version"] == "test-version"


def test_material_corpus_repository_rejects_invalid_manifests(
    tmp_path: Path,
) -> None:
    manifest_path = tmp_path / "latest.json"
    manifest_path.write_text('{"version": "broken", "files": []}', encoding="utf-8")
    repository = MaterialCorpusRepository(manifest_path)

    with pytest.raises(MaterialCorpusError):
        repository.get_material_path()


def test_material_corpus_repository_reads_sharded_packs(tmp_path: Path) -> None:
    repository = write_sharded_corpus(tmp_path)

    pack = repository.get_pack()
    summary = repository.public_summary()

    assert pack.format == "sharded-v1"
    assert pack.version == "2026.11.22"
    assert pack.poetry_path == "catalogs/poetry.json"
    assert pack.poetry_record_count == 1
    assert pack.allusion_record_count == 1
    assert summary["available"] is True
    assert summary["format"] == "sharded-v1"
    assert summary["materialRecordCount"] == 1
    assert summary["verifiedAllusionCount"] == 1
    assert repository.get_material_path().name == "poetry.json"
    assert repository.get_allusion_path() is not None
    assert repository.load_materials()[0]["id"] == "line-1"


def test_material_corpus_repository_rejects_sharded_pack_without_poetry(
    tmp_path: Path,
) -> None:
    manifest_path = tmp_path / "latest.json"
    manifest_path.write_text(
        json.dumps(
            {
                "version": "2026.11.22",
                "format": "sharded-v1",
                "catalogs": [
                    {"kind": "allusions", "path": "catalogs/allusions.json"},
                ],
            }
        ),
        encoding="utf-8",
    )
    repository = MaterialCorpusRepository(manifest_path)

    with pytest.raises(MaterialCorpusError):
        repository.get_pack()


def test_material_corpus_repository_rejects_paths_outside_the_pack(
    tmp_path: Path,
) -> None:
    manifest_path = tmp_path / "latest.json"
    manifest_path.write_text(
        json.dumps(
            {
                "version": "2026.11.22",
                "format": "sharded-v1",
                "catalogs": [
                    {"kind": "poetry", "path": "../escape.json", "recordCount": 1},
                ],
            }
        ),
        encoding="utf-8",
    )
    repository = MaterialCorpusRepository(manifest_path)

    with pytest.raises(MaterialCorpusError):
        repository.get_pack()


def test_material_corpus_repository_expands_a_columnar_catalog() -> None:
    repository = MaterialCorpusRepository(FIXTURE_PACK / "latest.json")

    materials = repository.load_materials()

    assert len(materials) == 12
    assert materials[0]["id"] == "poem-yongliu:0"
    assert materials[0]["lineText"] == "不知細葉誰裁出"
    assert materials[0]["searchText"] == "不知细叶谁裁出"
    assert materials[0]["title"] == "詠柳"
    assert materials[0]["author"] == "賀知章"
    assert materials[0]["sourceName"] == "palemoky/chinese-poetry@a905560"
    assert materials[0]["lineLength"] == 7


def test_material_corpus_repository_rejects_a_broken_columnar_catalog(
    tmp_path: Path,
) -> None:
    catalogs_dir = tmp_path / "catalogs"
    catalogs_dir.mkdir(parents=True)
    payload = encode_poetry_catalog(
        [
            {
                "id": "poem-a:0",
                "lineText": "空山新雨後",
                "title": "山居秋暝",
                "author": "王維",
                "dynasty": "唐",
                "lineLength": 5,
            }
        ],
        "test-2026.12.08",
    )
    payload["columns"]["text"] = []
    (catalogs_dir / "poetry.json").write_text(
        json.dumps(payload, ensure_ascii=False),
        encoding="utf-8",
    )
    (tmp_path / "latest.json").write_text(
        json.dumps(
            {
                "version": "test-2026.12.08",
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
    repository = MaterialCorpusRepository(tmp_path / "latest.json")

    with pytest.raises(MaterialCorpusError):
        repository.load_materials()


def test_default_repository_uses_the_configured_manifest(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("ZHUOJU_DATA_PACK_MANIFEST", str(FIXTURE_PACK / "latest.json"))
    get_default_material_corpus_repository.cache_clear()
    try:
        repository = get_default_material_corpus_repository()

        assert repository.manifest_path == FIXTURE_PACK / "latest.json"
        assert repository.get_pack().version == "test-2026.12.08"
    finally:
        get_default_material_corpus_repository.cache_clear()


def test_default_repository_resolves_a_relative_manifest_from_the_project_root(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv(
        "ZHUOJU_DATA_PACK_MANIFEST",
        "apps/api/tests/fixtures/poetry-pack/latest.json",
    )
    get_default_material_corpus_repository.cache_clear()
    project_root = Path(__file__).resolve().parents[3]
    try:
        repository = get_default_material_corpus_repository()

        assert repository.manifest_path == project_root / (
            "apps/api/tests/fixtures/poetry-pack/latest.json"
        )
    finally:
        get_default_material_corpus_repository.cache_clear()
