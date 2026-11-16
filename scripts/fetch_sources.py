from __future__ import annotations

import argparse
import hashlib
import json
import re
import urllib.request
from pathlib import Path
from typing import Any

MAX_DEFAULT_BYTES = 100 * 1024 * 1024
COMMIT_PATTERN = re.compile(r"^[0-9a-f]{40}$")


def load_source_lock(path: Path) -> dict[str, Any]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict):
        raise TypeError("sources.lock.json must contain an object")
    return payload


def validate_source_lock(payload: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    sources = payload.get("sources")
    if not isinstance(sources, list) or not sources:
        return ["sources must be a non-empty array"]

    for index, source in enumerate(sources):
        if not isinstance(source, dict):
            errors.append(f"sources[{index}] must be an object")
            continue
        source_id = source.get("id", f"sources[{index}]")
        if not COMMIT_PATTERN.fullmatch(str(source.get("commit", ""))):
            errors.append(f"{source_id}: commit must be a 40-character lowercase SHA")
        if not str(source.get("license", "")).strip():
            errors.append(f"{source_id}: license is required")
        if not str(source.get("archiveUrl", "")).startswith("https://"):
            errors.append(f"{source_id}: archiveUrl must use HTTPS")
        if not str(source.get("use", "")).strip():
            errors.append(f"{source_id}: use is required")
    return errors


def download_source(
    source: dict[str, Any],
    output_dir: Path,
    *,
    maximum_bytes: int = MAX_DEFAULT_BYTES,
) -> Path:
    expected_hash = str(source.get("sha256", ""))
    if not re.fullmatch(r"[0-9a-f]{64}", expected_hash):
        raise ValueError("refusing to download without a pinned SHA-256")

    output_dir.mkdir(parents=True, exist_ok=True)
    destination = output_dir / f"{source['id']}-{source['commit']}.zip"
    digest = hashlib.sha256()
    downloaded = 0

    with (
        urllib.request.urlopen(source["archiveUrl"], timeout=30) as response,
        destination.open("wb") as handle,
    ):
        while chunk := response.read(1024 * 1024):
            downloaded += len(chunk)
            if downloaded > maximum_bytes:
                destination.unlink(missing_ok=True)
                raise ValueError(f"download exceeds {maximum_bytes} bytes")
            digest.update(chunk)
            handle.write(chunk)

    if digest.hexdigest() != expected_hash:
        destination.unlink(missing_ok=True)
        raise ValueError("downloaded archive SHA-256 does not match the lock file")
    return destination


def main() -> int:
    parser = argparse.ArgumentParser(description="Download fixed-commit poetry source archives.")
    parser.add_argument(
        "--lock",
        type=Path,
        default=Path("data/sources.lock.json"),
    )
    parser.add_argument("--output", type=Path, default=Path("data/raw"))
    parser.add_argument("--source")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--max-mb", type=int, default=100)
    args = parser.parse_args()

    payload = load_source_lock(args.lock)
    errors = validate_source_lock(payload)
    if errors:
        for error in errors:
            print(error)
        return 1

    if not args.download:
        print("Source lock is structurally valid. Use --download only after pinned SHA values exist.")
        return 0

    sources = payload["sources"]
    selected = [
        source
        for source in sources
        if args.source is None or source.get("id") == args.source
    ]
    if not selected:
        raise ValueError(f"unknown source: {args.source}")

    for source in selected:
        print(
            download_source(
                source,
                args.output,
                maximum_bytes=args.max_mb * 1024 * 1024,
            )
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
