import json
from pathlib import Path

from scripts.build_allusion_index import build_allusion_index


def valid_record(index: int) -> dict:
    return {
        "id": f"allusion-{index}",
        "headword": f"旧梦{index}",
        "aliases": ["旧时梦"],
        "category": "情思",
        "summary": f"旧梦释义{index}",
        "literalMeaning": "旧日梦境",
        "extendedMeaning": "追忆与惘然",
        "poeticUses": ["怀旧"],
        "themes": ["追忆"],
        "emotions": ["惘然"],
        "scenes": ["夜"],
        "seasons": [],
        "figures": [],
        "origin": {
            "originalText": f"旧梦原文{index}",
            "sourceName": "原典",
            "sourceUrl": f"https://example.org/{index}",
            "sourceTier": "secondary",
            "sourceHash": "a" * 64,
            "verifiedAt": "2026-11-22T00:00:00Z",
            "dataVersion": "test-v1",
        },
        "examples": [{"text": f"旧梦用例{index}"}],
        "relatedIds": [],
        "confusableIds": [],
        "status": "verified",
        "creationMethod": "human_verified",
        "verifiedAt": "2026-11-22T00:00:00Z",
        "dataVersion": "test-v1",
    }


def test_builds_catalog_and_detail_shards(tmp_path: Path) -> None:
    input_path = tmp_path / "allusions.jsonl"
    output_dir = tmp_path / "output"
    records = [valid_record(2), valid_record(1)]
    input_path.write_text(
        "\n".join(json.dumps(record, ensure_ascii=False) for record in records)
        + "\n",
        encoding="utf-8",
    )

    manifest = build_allusion_index(
        input_path=input_path,
        output_dir=output_dir,
        shard_size=1,
        data_version="test-v1",
    )

    catalog = json.loads(
        (output_dir / "catalogs/allusions.json").read_text(encoding="utf-8")
    )
    assert [record["id"] for record in catalog["records"]] == [
        "allusion-1",
        "allusion-2",
    ]
    assert "origin" not in catalog["records"][0]
    assert manifest["recordCount"] == 2
    assert manifest["verifiedCount"] == 2
    assert len(manifest["shards"]) == 2
