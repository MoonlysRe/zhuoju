from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
from typing import Any

MAX_PACK_BYTES = 50 * 1024 * 1024


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify_manifest(manifest_path: Path, base_dir: Path) -> list[str]:
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        return [f"manifest cannot be read: {error}"]

    errors: list[str] = []
    if not str(manifest.get("version", "")).strip():
        errors.append("manifest version is required")

    files = manifest.get("files")
    if not isinstance(files, list) or not files:
        return errors + ["manifest files must be a non-empty array"]

    total_size = 0
    base = base_dir.resolve()
    for index, entry in enumerate(files):
        if not isinstance(entry, dict):
            errors.append(f"files[{index}] must be an object")
            continue
        relative = PurePosixPath(str(entry.get("path", "")))
        if relative.is_absolute() or ".." in relative.parts or not relative.parts:
            errors.append(f"files[{index}] has an unsafe path")
            continue
        target = (base / Path(*relative.parts)).resolve()
        if base not in target.parents and target != base:
            errors.append(f"files[{index}] escapes the pack directory")
            continue
        if not target.is_file():
            errors.append(f"files[{index}] is missing: {relative}")
            continue

        expected_size = entry.get("size")
        actual_size = target.stat().st_size
        total_size += actual_size
        if expected_size != actual_size:
            errors.append(
                f"files[{index}] size mismatch for {relative}: {expected_size} != {actual_size}"
            )
        expected_hash = str(entry.get("sha256", ""))
        actual_hash = sha256_file(target)
        if expected_hash != actual_hash:
            errors.append(f"files[{index}] sha256 mismatch for {relative}")

    if total_size > MAX_PACK_BYTES:
        errors.append(f"offline pack exceeds 50MB: {total_size} bytes")
    return errors


def build_manifest(
    input_dir: Path,
    manifest_path: Path,
    *,
    version: str,
) -> dict[str, Any]:
    files = []
    total_size = 0
    for path in sorted(input_dir.rglob("*")):
        if not path.is_file() or path.resolve() == manifest_path.resolve():
            continue
        relative = path.relative_to(input_dir).as_posix()
        size = path.stat().st_size
        total_size += size
        files.append(
            {
                "path": relative,
                "size": size,
                "sha256": sha256_file(path),
            }
        )

    if total_size > MAX_PACK_BYTES:
        raise ValueError(f"offline pack exceeds 50MB: {total_size} bytes")

    manifest = {
        "version": version,
        "totalSize": total_size,
        "files": files,
    }
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser(description="Build or verify a Zhuoju offline data manifest.")
    parser.add_argument("--input", type=Path, default=Path("data/generated/pack"))
    parser.add_argument(
        "--manifest",
        type=Path,
        default=Path("data/generated/manifest.json"),
    )
    parser.add_argument("--version", default="2026.11.17")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    if args.check:
        errors = verify_manifest(args.manifest, args.input)
        if errors:
            for error in errors:
                print(error)
            return 1
        print("Offline pack manifest is valid.")
        return 0

    build_manifest(args.input, args.manifest, version=args.version)
    print(f"Wrote manifest: {args.manifest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
