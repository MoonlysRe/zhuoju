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


def test_material_corpus_repository_resolves_manifest_files(
    tmp_path: Path,
) -> None:
    repository = write_corpus(tmp_path)

    assert repository.get_manifest()["version"] == "test-version"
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
