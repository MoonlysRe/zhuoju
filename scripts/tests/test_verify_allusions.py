import hashlib
import json
from pathlib import Path

from scripts.build_offline_pack import verify_manifest
from scripts.verify_allusions import validate_allusion


def valid_record() -> dict[str, str]:
    return {
        "id": "allusion-1",
        "originalText": "朝菌不知晦朔，蟪蛄不知春秋。",
        "sourceName": "庄子·逍遥游",
        "sourceUrl": "https://example.org/zhuangzi",
        "sourceTier": "primary",
        "verifiedAt": "2026-11-17T00:00:00Z",
        "dataVersion": "2026.11.17",
        "sourceHash": "a" * 64,
        "creationMethod": "human_verified",
    }


def test_formal_record_requires_original_text_and_source_url() -> None:
    record = valid_record()
    record["originalText"] = ""
    record.pop("sourceUrl")

    errors = validate_allusion(record)

    assert any("originalText" in error for error in errors)
    assert any("sourceUrl" in error for error in errors)


def test_unverified_ai_candidate_cannot_enter_primary_or_secondary_tier() -> None:
    record = valid_record()
    record["creationMethod"] = "ai_candidate_unverified"

    errors = validate_allusion(record)

    assert any("AI" in error for error in errors)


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

    errors = verify_manifest(manifest_path, tmp_path)

    assert any("sha256" in error.lower() for error in errors)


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
