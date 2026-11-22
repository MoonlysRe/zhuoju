import json
from pathlib import Path

import pytest

from app.services.material_corpus import (
    MaterialCorpusError,
    MaterialCorpusRepository,
)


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
    catalogs_dir = root / "catalogs"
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
