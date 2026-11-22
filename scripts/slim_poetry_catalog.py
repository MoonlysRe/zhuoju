"""Rebuild an existing sharded pack's poetry catalog into the columnar shape.

The 2026-11-22 pack shipped a 278 MB ``{"records": [...]}`` poetry catalog.
Rebuilding it column-wise removes the per-record duplication without touching
the shard payloads, so the record set, provenance and version stay the same.

Usage:
    python scripts/slim_poetry_catalog.py \
        --pack data/generated/sharded-pack \
        --latest apps/web/public/data-packs/latest.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
from pathlib import Path
from typing import Any

if str(Path(__file__).resolve().parents[1]) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.build_sharded_pack import canonical_json
from scripts.poetry_catalog import encode_poetry_catalog, is_columnar_catalog


class SlimCatalogError(RuntimeError):
    pass


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def _poetry_catalog_entry(manifest: dict[str, Any]) -> dict[str, Any]:
    catalogs = manifest.get("catalogs")
    if not isinstance(catalogs, list):
        raise SlimCatalogError("pack manifest is missing catalogs")
    for catalog in catalogs:
        if isinstance(catalog, dict) and catalog.get("kind") == "poetry":
            return catalog
    raise SlimCatalogError("pack manifest is missing the poetry catalog")


def _records_from_shards(
    pack_dir: Path, manifest: dict[str, Any]
) -> list[dict[str, Any]]:
    shards = manifest.get("shards")
    if not isinstance(shards, list):
        raise SlimCatalogError("pack manifest is missing shards")
    paths = sorted(
        shard["path"]
        for shard in shards
        if isinstance(shard, dict)
        and shard.get("kind") == "poetry"
        and isinstance(shard.get("path"), str)
    )
    if not paths:
        raise SlimCatalogError("pack manifest has no poetry shards")
    records: list[dict[str, Any]] = []
    for relative in paths:
        payload = _read_json(pack_dir / relative)
        chunk = payload.get("records") if isinstance(payload, dict) else payload
        if not isinstance(chunk, list) or not all(
            isinstance(record, dict) for record in chunk
        ):
            raise SlimCatalogError(f"poetry shard {relative} is not a record array")
        records.extend(chunk)
    return records


def slim_pack(
    pack_dir: Path,
    latest_path: Path | None = None,
    *,
    dry_run: bool = False,
    from_shards: bool = False,
) -> dict[str, Any]:
    manifest_path = pack_dir / "manifest.json"
    manifest = _read_json(manifest_path)
    if not isinstance(manifest, dict):
        raise SlimCatalogError("pack manifest must be an object")

    entry = _poetry_catalog_entry(manifest)
    relative = entry.get("path")
    if not isinstance(relative, str) or not relative:
        raise SlimCatalogError("poetry catalog entry is missing a path")
    catalog_path = pack_dir / relative
    payload = None if from_shards else _read_json(catalog_path)

    if payload is not None and is_columnar_catalog(payload):
        return {
            "status": "already-columnar",
            "path": str(catalog_path),
            "size": catalog_path.stat().st_size,
            "count": payload.get("count"),
        }

    if from_shards:
        records = _records_from_shards(pack_dir, manifest)
    else:
        records = payload.get("records") if isinstance(payload, dict) else payload
        if not isinstance(records, list) or not all(
            isinstance(record, dict) for record in records
        ):
            raise SlimCatalogError("poetry catalog is not a record array")

    version = manifest.get("version")
    if not isinstance(version, str) or not version:
        raise SlimCatalogError("pack manifest is missing a version")

    declared = entry.get("recordCount")
    if isinstance(declared, int) and not isinstance(declared, bool) and declared != len(records):
        raise SlimCatalogError(
            f"record count mismatch: manifest says {declared}, source has {len(records)}"
        )

    slim = encode_poetry_catalog(records, version)
    data = canonical_json(slim)
    old_size = catalog_path.stat().st_size
    new_size = len(data)
    digest = hashlib.sha256(data).hexdigest()

    if not dry_run:
        temporary = catalog_path.with_name(catalog_path.name + ".tmp")
        temporary.write_bytes(data)
        os.replace(temporary, catalog_path)

        entry["size"] = new_size
        entry["sha256"] = digest
        entry["recordCount"] = slim["count"]

        total_size = manifest.get("totalSize")
        if isinstance(total_size, int) and not isinstance(total_size, bool):
            manifest["totalSize"] = total_size - old_size + new_size
        stats = manifest.get("stats")
        if isinstance(stats, dict) and "poetryRecords" in stats:
            stats["poetryRecords"] = slim["count"]

        manifest_bytes = canonical_json(manifest)
        manifest_path.write_bytes(manifest_bytes)
        if latest_path is not None:
            latest_path.parent.mkdir(parents=True, exist_ok=True)
            latest_path.write_bytes(manifest_bytes)

    return {
        "status": "rebuilt",
        "path": str(catalog_path),
        "count": slim["count"],
        "sources": len(slim["sources"]),
        "poems": len(slim["poems"]),
        "oldSize": old_size,
        "size": new_size,
        "sha256": digest,
        "dryRun": dry_run,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Rebuild a sharded pack poetry catalog into the columnar shape."
    )
    parser.add_argument(
        "--pack",
        type=Path,
        default=Path("data/generated/sharded-pack"),
        help="Sharded pack directory containing manifest.json.",
    )
    parser.add_argument(
        "--latest",
        type=Path,
        default=Path("apps/web/public/data-packs/latest.json"),
        help="Web manifest copy to update; pass an empty string to skip.",
    )
    parser.add_argument(
        "--from-shards",
        action="store_true",
        help="Rebuild from poetry/shard-*.json instead of the current catalog.",
    )
    parser.add_argument("--dry-run", action="store_true")
    arguments = parser.parse_args()

    latest = arguments.latest if str(arguments.latest) not in ("", ".") else None
    result = slim_pack(
        arguments.pack,
        latest,
        dry_run=arguments.dry_run,
        from_shards=arguments.from_shards,
    )
    if result["status"] == "already-columnar":
        print(f"Poetry catalog is already columnar: {result['count']} records.")
        return 0
    megabytes = 1024 * 1024
    print(
        "Rebuilt poetry catalog: "
        f"{result['oldSize'] / megabytes:.1f} MB -> {result['size'] / megabytes:.1f} MB "
        f"({result['count']} records, {result['sources']} sources, "
        f"{result['poems']} poems)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
