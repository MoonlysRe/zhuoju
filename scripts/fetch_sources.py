from __future__ import annotations

import argparse
import hashlib
import json
import re
import urllib.request
import zipfile
from pathlib import Path, PurePosixPath
from typing import Any

try:
    from scripts.build_corpus import is_allowed_dynasty
except ModuleNotFoundError:
    from build_corpus import is_allowed_dynasty

MAX_DEFAULT_BYTES = 300 * 1024 * 1024
COMMIT_PATTERN = re.compile(r"^[0-9a-f]{40}$")
SHA256_PATTERN = re.compile(r"^[0-9a-f]{64}$")
WERNER_COMMIT = "4cfe49c06858e00d15f84d192fe5294295f79689"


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
        status = str(source.get("status", ""))
        sha256 = str(source.get("sha256", ""))
        if status == "fetched" and not SHA256_PATTERN.fullmatch(sha256):
            errors.append(
                f"{source_id}: fetched sources require a pinned SHA-256"
            )
    return errors


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def extract_werner_archive(
    archive_path: Path,
    output_dir: Path,
    *,
    expected_sha256: str,
) -> dict[str, Any]:
    actual_hash = file_sha256(archive_path)
    if actual_hash != expected_sha256:
        raise ValueError(
            f"archive SHA-256 mismatch: expected {expected_sha256}, got {actual_hash}"
        )

    try:
        archive = zipfile.ZipFile(archive_path)
    except zipfile.BadZipFile as error:
        raise ValueError(f"invalid source archive: {error}") from error

    extracted: list[dict[str, Any]] = []
    license_found = False
    with archive:
        for entry in archive.infolist():
            pure = PurePosixPath(entry.filename)
            if pure.is_absolute() or ".." in pure.parts:
                raise ValueError(f"unsafe archive path: {entry.filename}")
            if WERNER_COMMIT[:8] not in pure.parts[0]:
                raise ValueError(
                    f"archive root does not match pinned commit: {entry.filename}"
                )

            if entry.is_dir():
                continue
            if pure.name == "LICENSE":
                license_text = archive.read(entry).decode("utf-8-sig")
                if "MIT License" not in license_text:
                    raise ValueError("Werneror/Poetry archive is not MIT licensed")
                license_found = True
                continue
            if pure.suffix.lower() != ".csv":
                continue
            if not is_allowed_dynasty(pure.stem):
                continue

            payload = archive.read(entry)
            output_dir.mkdir(parents=True, exist_ok=True)
            target = output_dir / pure.name
            target.write_bytes(payload)
            extracted.append(
                {
                    "name": pure.name,
                    "bytes": len(payload),
                    "sha256": hashlib.sha256(payload).hexdigest(),
                }
            )

    if not license_found:
        raise ValueError("Werneror/Poetry archive does not contain a LICENSE")
    if not extracted:
        raise ValueError("Werneror/Poetry archive contains no allowed CSV sources")

    return {
        "sha256": actual_hash,
        "csvCount": len(extracted),
        "files": sorted(extracted, key=lambda item: item["name"]),
    }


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
    parser.add_argument("--archive", type=Path)
    parser.add_argument(
        "--extract-dir",
        type=Path,
        default=Path("data/raw/werneror-poetry"),
    )
    parser.add_argument("--max-mb", type=int, default=300)
    args = parser.parse_args()

    payload = load_source_lock(args.lock)
    errors = validate_source_lock(payload)
    if errors:
        for error in errors:
            print(error)
        return 1

    if not args.download and not args.archive:
        print(
            "Source lock is structurally valid. "
            "Use --download or --archive to verify and extract sources."
        )
        return 0

    sources = payload["sources"]
    if args.archive:
        source = next(
            (
                item
                for item in sources
                if item.get("id") == (args.source or "werneror-poetry")
            ),
            None,
        )
        if not source:
            raise ValueError("unknown source")
        if source.get("id") != "werneror-poetry":
            raise ValueError("--archive currently supports werneror-poetry only")
        expected_hash = str(source.get("sha256") or "")
        if not SHA256_PATTERN.fullmatch(expected_hash):
            raise ValueError("source lock does not contain a pinned SHA-256")
        print(
            json.dumps(
                extract_werner_archive(
                    args.archive,
                    args.extract_dir,
                    expected_sha256=expected_hash,
                ),
                ensure_ascii=False,
                sort_keys=True,
            )
        )
        return 0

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
