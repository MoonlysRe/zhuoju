from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from scripts.poetry_catalog import is_columnar_catalog
from scripts.slim_poetry_catalog import SlimCatalogError, slim_pack


def write_legacy_pack(root: Path, count: int = 3) -> dict[str, Any]:
    pack_dir = root / "pack"
    catalog_path = pack_dir / "catalogs" / "poetry.json"
    catalog_path.parent.mkdir(parents=True)
    records = [
        {
            "id": f"poem-{index}:0:0",
            "lineText": "空山新雨後",
            "title": "山居秋暝",
            "author": "王維",
            "dynasty": "唐",
            "lineLength": 5,
            "sourceName": "palemoky/chinese-poetry@a905560f",
            "sourceUrl": "https://example.org/tang.json",
            "sourceTier": "secondary",
            "dataVersion": "2026.11.22",
        }
        for index in range(count)
    ]
    catalog_bytes = json.dumps({"records": records}, ensure_ascii=False).encode("utf-8")
    catalog_path.write_bytes(catalog_bytes)

    manifest = {
        "schemaVersion": 2,
        "format": "sharded-v1",
        "version": "2026.11.22",
        "totalSize": 1024 + len(catalog_bytes),
        "capabilities": {
            "poetry": True,
            "allusions": False,
            "fullOfflineDownload": False,
        },
        "catalogs": [
            {
                "kind": "poetry",
                "path": "catalogs/poetry.json",
                "size": len(catalog_bytes),
                "sha256": "0" * 64,
                "recordCount": count,
            }
        ],
        "shards": [],
        "stats": {"poetryRecords": count},
    }
    (pack_dir / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    return manifest


def test_rebuilds_a_legacy_catalog_in_place(tmp_path: Path) -> None:
    manifest = write_legacy_pack(tmp_path)
    latest = tmp_path / "public" / "latest.json"

    result = slim_pack(tmp_path / "pack", latest)

    assert result["status"] == "rebuilt"
    assert result["count"] == 3
    assert result["size"] < result["oldSize"]

    payload = json.loads(
        (tmp_path / "pack" / "catalogs" / "poetry.json").read_text(encoding="utf-8")
    )
    assert is_columnar_catalog(payload)

    updated = json.loads(
        (tmp_path / "pack" / "manifest.json").read_text(encoding="utf-8")
    )
    catalog_entry = updated["catalogs"][0]
    assert catalog_entry["size"] == result["size"]
    assert catalog_entry["sha256"] == result["sha256"]
    assert updated["totalSize"] == manifest["totalSize"] - result["oldSize"] + result["size"]
    assert updated["stats"]["poetryRecords"] == 3

    assert latest.is_file()
    assert json.loads(latest.read_text(encoding="utf-8")) == updated


def test_is_idempotent(tmp_path: Path) -> None:
    write_legacy_pack(tmp_path)
    slim_pack(tmp_path / "pack")

    second = slim_pack(tmp_path / "pack")

    assert second["status"] == "already-columnar"


def test_dry_run_does_not_touch_the_pack(tmp_path: Path) -> None:
    manifest = write_legacy_pack(tmp_path)
    catalog_path = tmp_path / "pack" / "catalogs" / "poetry.json"
    before = catalog_path.read_bytes()

    result = slim_pack(tmp_path / "pack", None, dry_run=True)

    assert result["status"] == "rebuilt"
    assert result["dryRun"] is True
    assert catalog_path.read_bytes() == before
    assert json.loads((tmp_path / "pack" / "manifest.json").read_text(encoding="utf-8")) == manifest


def test_rejects_a_pack_without_a_poetry_catalog(tmp_path: Path) -> None:
    pack_dir = tmp_path / "pack"
    pack_dir.mkdir()
    (pack_dir / "manifest.json").write_text(
        json.dumps({"version": "2026.11.22", "catalogs": []}),
        encoding="utf-8",
    )

    with pytest.raises(SlimCatalogError):
        slim_pack(pack_dir)


def test_rejects_a_catalog_that_is_not_a_record_array(tmp_path: Path) -> None:
    write_legacy_pack(tmp_path)
    (tmp_path / "pack" / "catalogs" / "poetry.json").write_text(
        json.dumps({"records": "nope"}),
        encoding="utf-8",
    )

    with pytest.raises(SlimCatalogError):
        slim_pack(tmp_path / "pack")
