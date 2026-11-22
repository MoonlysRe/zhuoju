from __future__ import annotations

import json
from pathlib import Path

import pytest

from scripts.build_offline_pack import verify_manifest
from scripts.build_sharded_pack import build_sharded_pack


def poem(index: int) -> dict:
    return {
        "id": f"poem-{index}",
        "lineText": f"空山新雨后{index}",
        "searchText": f"空山新雨后{index}",
        "title": f"山居{index}",
        "author": "王维",
        "dynasty": "唐",
        "lineLength": 5,
        "sourceName": "fixed-source",
        "sourceTier": "secondary",
    }


def allusion(index: int) -> dict:
    return {
        "id": f"allusion-{index}",
        "headword": f"旧梦{index}",
        "aliases": ["梦"],
        "category": "梦",
        "summary": "测试典故",
        "literalMeaning": "旧日梦境",
        "extendedMeaning": "追忆与惘然",
        "poeticUses": ["怀旧"],
        "themes": ["梦"],
        "emotions": ["惘然"],
        "scenes": ["夜"],
        "status": "verified",
        "creationMethod": "machine_extracted_verified",
        "dataVersion": "fixture-1",
        "origin": {
            "originalText": f"旧梦原文{index}",
            "sourceName": "测试原典",
            "sourceUrl": f"https://example.com/source/{index}",
            "sourceTier": "secondary",
            "sourceHash": "a" * 64,
            "verifiedAt": "2026-11-22T00:00:00Z",
            "dataVersion": "fixture-1"
        },
        "examples": [{"text": f"旧梦用例{index}"}],
    }


def test_builds_manifest_catalogs_and_content_addressed_shards(
    tmp_path: Path,
) -> None:
    materials_path = tmp_path / "materials.json"
    allusions_path = tmp_path / "allusions.jsonl"
    output_dir = tmp_path / "pack"
    materials_path.write_text(
        json.dumps([poem(1), poem(2), poem(3)], ensure_ascii=False),
        encoding="utf-8",
    )
    allusions_path.write_text(
        "\n".join(
            json.dumps(record, ensure_ascii=False)
            for record in [allusion(1), allusion(2)]
        )
        + "\n",
        encoding="utf-8",
    )

    manifest = build_sharded_pack(
        materials_path=materials_path,
        allusions_path=allusions_path,
        output_dir=output_dir,
        version="fixture-1",
        poetry_shard_size=2,
        allusion_shard_size=2,
    )

    assert manifest["format"] == "sharded-v1"
    assert manifest["schemaVersion"] == 2
    assert manifest["stats"] == {
        "poetryRecords": 3,
        "poetryShards": 2,
        "allusionRecords": 2,
        "allusionShards": 1,
    }
    assert manifest["catalogs"][0]["recordCount"] == 3
    assert manifest["catalogs"][1]["recordCount"] == 2
    catalog = json.loads(
        (output_dir / "catalogs/allusions.json").read_text(encoding="utf-8")
    )
    catalog_record = catalog["records"][0]
    assert catalog_record["sourceName"] == "测试原典"
    assert catalog_record["sourceUrl"] == "https://example.com/source/1"
    assert catalog_record["sourceTier"] == "secondary"
    assert catalog_record["dataVersion"] == "fixture-1"
    assert catalog_record["creationMethod"] == "machine_extracted_verified"
    assert verify_manifest(output_dir / "manifest.json", output_dir) == []


def test_rebuild_is_byte_deterministic(tmp_path: Path) -> None:
    materials_path = tmp_path / "materials.json"
    materials_path.write_text(json.dumps([poem(2), poem(1)]), encoding="utf-8")

    first = build_sharded_pack(
        materials_path=materials_path,
        allusions_path=None,
        output_dir=tmp_path / "first",
        version="fixture-1",
        poetry_shard_size=1,
        allusion_shard_size=10,
    )
    second = build_sharded_pack(
        materials_path=materials_path,
        allusions_path=None,
        output_dir=tmp_path / "second",
        version="fixture-1",
        poetry_shard_size=1,
        allusion_shard_size=10,
    )

    assert first["shards"] == second["shards"]
    for entry in first["shards"]:
        assert (tmp_path / "first" / entry["path"]).read_bytes() == (
            tmp_path / "second" / entry["path"]
        ).read_bytes()


def test_rejects_duplicate_ids(tmp_path: Path) -> None:
    materials_path = tmp_path / "materials.json"
    materials_path.write_text(
        json.dumps([poem(1), poem(1)]),
        encoding="utf-8",
    )

    with pytest.raises(ValueError, match="duplicate.*id"):
        build_sharded_pack(
            materials_path=materials_path,
            allusions_path=None,
            output_dir=tmp_path / "pack",
            version="fixture-1",
            poetry_shard_size=1,
            allusion_shard_size=1,
        )


def test_verifier_rejects_duplicate_paths_and_unknown_dependencies(
    tmp_path: Path,
) -> None:
    materials_path = tmp_path / "materials.json"
    output_dir = tmp_path / "pack"
    materials_path.write_text(json.dumps([poem(1)]), encoding="utf-8")
    manifest = build_sharded_pack(
        materials_path=materials_path,
        allusions_path=None,
        output_dir=output_dir,
        version="fixture-1",
        poetry_shard_size=1,
        allusion_shard_size=1,
    )
    manifest["catalogs"].append(dict(manifest["catalogs"][0]))
    (output_dir / "manifest.json").write_text(
        json.dumps(manifest), encoding="utf-8"
    )
    assert any(
        "duplicate" in error
        for error in verify_manifest(output_dir / "manifest.json", output_dir)
    )

    manifest["catalogs"].pop()
    manifest["shards"][0]["dependencies"] = ["missing-shard"]
    (output_dir / "manifest.json").write_text(
        json.dumps(manifest), encoding="utf-8"
    )
    assert any(
        "dependency" in error
        for error in verify_manifest(output_dir / "manifest.json", output_dir)
    )


def test_verifier_rejects_a_tampered_shard(tmp_path: Path) -> None:
    materials_path = tmp_path / "materials.json"
    output_dir = tmp_path / "pack"
    materials_path.write_text(json.dumps([poem(1)]), encoding="utf-8")
    manifest = build_sharded_pack(
        materials_path=materials_path,
        allusions_path=None,
        output_dir=output_dir,
        version="fixture-1",
        poetry_shard_size=1,
        allusion_shard_size=1,
    )
    shard_path = output_dir / manifest["shards"][0]["path"]
    shard_path.write_bytes(b"tampered")

    assert any(
        "size mismatch" in error or "sha256 mismatch" in error
        for error in verify_manifest(output_dir / "manifest.json", output_dir)
    )
