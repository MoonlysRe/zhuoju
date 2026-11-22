from __future__ import annotations

import json
from pathlib import Path

from scripts import build_offline_pack


def test_manifest_total_can_exceed_legacy_50mb_limit(
    tmp_path: Path, monkeypatch
) -> None:
    payload = tmp_path / "materials.json"
    with payload.open("wb") as handle:
        handle.truncate(50 * 1024 * 1024 + 1)
    digest = "a" * 64
    monkeypatch.setattr(build_offline_pack, "sha256_file", lambda _: digest)
    manifest_path = tmp_path / "manifest.json"
    manifest_path.write_text(
        json.dumps(
            {
                "version": "large",
                "totalSize": 60 * 1024 * 1024,
                "files": [
                    {
                        "path": "materials.json",
                        "size": payload.stat().st_size,
                        "sha256": digest,
                    }
                ],
            }
        ),
        encoding="utf-8",
    )

    assert build_offline_pack.verify_manifest(manifest_path, tmp_path) == []
