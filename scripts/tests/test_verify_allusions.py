import hashlib
import json
from pathlib import Path

from scripts.build_offline_pack import verify_manifest
from scripts.verify_allusions import validate_allusion, validate_allusions


def valid_record(index: int = 1) -> dict:
    return {
        "id": f"allusion-{index}",
        "headword": f"庄周梦蝶{index}",
        "aliases": ["梦蝶"],
        "category": "人物",
        "summary": "梦中化蝶，醒来难辨物我。",
        "literalMeaning": "庄周梦见自己化为蝴蝶。",
        "extendedMeaning": "常用于写梦、变化与身世之感。",
        "poeticUses": ["梦境", "物我难分"],
        "themes": ["梦", "变化"],
        "emotions": ["惘然", "自省"],
        "scenes": ["夜", "梦境"],
        "seasons": [],
        "figures": ["庄周"],
        "origin": {
            "originalText": "昔者庄周梦为胡蝶，栩栩然胡蝶也。",
            "sourceTitle": "齐物论",
            "sourceName": "庄子",
            "author": "庄周",
            "dynasty": "先秦",
            "sourceUrl": "https://ctext.org/zhuangzi/adjustment-of-controversies/zh",
            "sourceTier": "primary",
            "sourceHash": "a" * 64,
            "verifiedAt": "2026-11-17T00:00:00Z",
            "dataVersion": "2026.11.17",
        },
        "examples": [
            {
                "text": "庄周梦胡蝶，胡蝶为庄周。",
                "title": "古风",
                "author": "李白",
                "dynasty": "唐",
                "sourceName": "全唐诗",
                "sourceUrl": "https://example.org/poem",
            }
        ],
        "relatedIds": [],
        "confusableIds": [],
        "status": "verified",
        "creationMethod": "human_verified",
        "verifiedAt": "2026-11-17T00:00:00Z",
        "dataVersion": "2026.11.17",
    }


def test_verified_allusion_requires_origin_and_usage_example() -> None:
    record = valid_record()
    record["examples"] = []

    assert any("usage" in error for error in validate_allusion(record))

    record = valid_record()
    del record["origin"]
    assert any("origin" in error for error in validate_allusion(record))


def test_formal_origin_requires_url_hash_and_primary_or_secondary_tier() -> None:
    record = valid_record()
    record["origin"]["sourceUrl"] = ""
    record["origin"]["sourceHash"] = "not-a-hash"
    record["origin"]["sourceTier"] = "ai_association"

    errors = validate_allusion(record)

    assert any("sourceUrl" in error for error in errors)
    assert any("sourceHash" in error for error in errors)
    assert any("sourceTier" in error for error in errors)


def test_ai_association_cannot_claim_verified_or_carry_origin() -> None:
    record = valid_record()
    record["status"] = "ai_association"
    record["creationMethod"] = "ai_generated"

    assert any("AI association" in error for error in validate_allusion(record))


def test_strict_count_counts_only_verified_records() -> None:
    verified = valid_record(1)
    candidate = {
        **valid_record(2),
        "status": "candidate",
        "creationMethod": "ai_candidate_unverified",
    }
    candidate.pop("origin", None)
    candidate["examples"] = []

    errors = validate_allusions(
        [verified, candidate],
        strict=True,
        minimum_count=2,
    )

    assert any("verified allusion count is 1" in error for error in errors)


def test_release_requires_at_least_300_verified_allusions() -> None:
    records = [valid_record(index) for index in range(299)]

    errors = validate_allusions(records, strict=True)

    assert any(
        "verified allusion count is 299" in error
        and "at least 300" in error
        for error in errors
    )


def test_manifest_rejects_a_fake_hash(tmp_path: Path) -> None:
    pack_file = tmp_path / "pack.bin"
    pack_file.write_bytes(b"real-content")
    manifest = {
        "version": "test-v1",
        "files": [
            {
                "path": "pack.bin",
                "size": pack_file.stat().st_size,
                "sha256": "0" * 64,
            }
        ],
    }
    manifest_path = tmp_path / "manifest.json"
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

    assert any(
        "sha256" in error.lower()
        for error in verify_manifest(manifest_path, tmp_path)
    )


def test_manifest_accepts_matching_hash(tmp_path: Path) -> None:
    pack_file = tmp_path / "pack.bin"
    pack_file.write_bytes(b"real-content")
    manifest = {
        "version": "test-v1",
        "files": [
            {
                "path": "pack.bin",
                "size": pack_file.stat().st_size,
                "sha256": hashlib.sha256(pack_file.read_bytes()).hexdigest(),
            }
        ],
    }
    manifest_path = tmp_path / "manifest.json"
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

    assert verify_manifest(manifest_path, tmp_path) == []
