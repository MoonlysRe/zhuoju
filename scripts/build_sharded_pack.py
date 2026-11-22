from __future__ import annotations

import argparse
import hashlib
import json
import sys
from collections.abc import Iterable
from pathlib import Path, PurePosixPath
from typing import Any

if str(Path(__file__).resolve().parents[1]) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.poetry_catalog import encode_poetry_catalog

PACK_VERSION = 2


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def safe_version(value: str) -> bool:
    if not value:
        return False
    first = value[0]
    return first.isascii() and first.isalnum() and all(
        char.isascii() and (char.isalnum() or char in "._-") for char in value
    )


def safe_relative(path: str) -> bool:
    candidate = PurePosixPath(path)
    return bool(path) and not candidate.is_absolute() and ".." not in candidate.parts


def canonical_json(value: Any) -> bytes:
    return (
        json.dumps(
            value,
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        )
        + "\n"
    ).encode("utf-8")


def load_json_array(path: Path) -> list[dict[str, Any]]:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, list):
        raise TypeError("materials must be a JSON array")
    if not all(isinstance(item, dict) for item in value):
        raise TypeError("materials must contain objects")
    return value


def load_jsonl(path: Path | None) -> list[dict[str, Any]]:
    if path is None or not path.exists():
        return []
    records: list[dict[str, Any]] = []
    for line_number, line in enumerate(
        path.read_text(encoding="utf-8").splitlines(), start=1
    ):
        if not line.strip():
            continue
        value = json.loads(line)
        if not isinstance(value, dict):
            raise TypeError(f"allusion line {line_number} must be an object")
        records.append(value)
    return records


def require_unique_ids(
    records: list[dict[str, Any]], label: str
) -> list[dict[str, Any]]:
    seen: set[str] = set()
    for record in records:
        record_id = str(record.get("id", "")).strip()
        if not record_id:
            raise ValueError(f"{label} record requires id")
        if record_id in seen:
            raise ValueError(f"{label} contains duplicate id: {record_id}")
        seen.add(record_id)
    return sorted(records, key=lambda record: str(record["id"]))


def chunks(
    records: list[dict[str, Any]], size: int
) -> Iterable[list[dict[str, Any]]]:
    for index in range(0, len(records), size):
        yield records[index : index + size]


def write_entry(
    output_dir: Path,
    relative_path: str,
    payload: Any,
    *,
    kind: str,
    shard_id: str | None = None,
    coverage: list[str] | None = None,
) -> tuple[dict[str, Any], dict[str, Any] | None]:
    if not safe_relative(relative_path):
        raise ValueError(f"unsafe output path: {relative_path}")
    data = canonical_json(payload)
    target = output_dir / Path(*PurePosixPath(relative_path).parts)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    digest = sha256_bytes(data)
    file_entry = {
        "path": relative_path,
        "size": len(data),
        "sha256": digest,
    }
    shard_entry = None
    if shard_id is not None:
        shard_entry = {
            "id": shard_id,
            "kind": kind,
            "path": relative_path,
            "size": len(data),
            "sha256": digest,
            "contentHash": digest,
            "coverage": coverage or [],
        }
    return file_entry, shard_entry


def allusion_catalog_record(record: dict[str, Any], shard_id: str) -> dict[str, Any]:
    fields = (
        "id",
        "headword",
        "aliases",
        "category",
        "summary",
        "literalMeaning",
        "extendedMeaning",
        "poeticUses",
        "themes",
        "emotions",
        "scenes",
        "seasons",
        "figures",
        "status",
        "creationMethod",
        "dataVersion",
        "sourceTier",
        "sourceName",
        "sourceUrl",
    )
    catalog = {field: record[field] for field in fields if field in record}
    origin = record.get("origin")
    if isinstance(origin, dict):
        catalog.setdefault("sourceName", origin.get("sourceName", ""))
        catalog.setdefault("sourceUrl", origin.get("sourceUrl", ""))
        catalog.setdefault("sourceTier", origin.get("sourceTier", ""))
        catalog.setdefault("dataVersion", origin.get("dataVersion", ""))
    catalog["shardId"] = shard_id
    return catalog


def build_sharded_pack(
    *,
    materials_path: Path,
    allusions_path: Path | None,
    output_dir: Path,
    version: str,
    poetry_shard_size: int,
    allusion_shard_size: int,
) -> dict[str, Any]:
    if not safe_version(version):
        raise ValueError("invalid pack version")
    if poetry_shard_size <= 0 or allusion_shard_size <= 0:
        raise ValueError("shard sizes must be positive")

    materials = require_unique_ids(load_json_array(materials_path), "poetry")
    allusions = require_unique_ids(load_jsonl(allusions_path), "allusion")
    output_dir.mkdir(parents=True, exist_ok=True)

    catalogs: list[dict[str, Any]] = []
    shards: list[dict[str, Any]] = []
    all_files: list[dict[str, Any]] = []

    for index, chunk in enumerate(chunks(materials, poetry_shard_size), start=1):
        shard_id = f"poetry-{index:05d}"
        _, shard = write_entry(
            output_dir,
            f"poetry/shard-{index:05d}.json",
            {"records": chunk},
            kind="poetry",
            shard_id=shard_id,
            coverage=sorted({str(record.get("dynasty", "")) for record in chunk}),
        )
        if shard is not None:
            all_files.append(
                {
                    "path": shard["path"],
                    "size": shard["size"],
                    "sha256": shard["sha256"],
                }
            )
            shards.append(shard)

    poetry_catalog_entry, _ = write_entry(
        output_dir,
        "catalogs/poetry.json",
        encode_poetry_catalog(materials, version),
        kind="poetry",
    )
    all_files.append(poetry_catalog_entry)
    catalogs.append(
        {
            "kind": "poetry",
            **poetry_catalog_entry,
            "recordCount": len(materials),
        }
    )

    allusion_records_with_shard: list[tuple[dict[str, Any], str]] = []
    for index, chunk in enumerate(chunks(allusions, allusion_shard_size), start=1):
        shard_id = f"allusions-{index:05d}"
        for record in chunk:
            allusion_records_with_shard.append((record, shard_id))
        _, shard = write_entry(
            output_dir,
            f"allusions/shard-{index:05d}.json",
            {"records": chunk},
            kind="allusions",
            shard_id=shard_id,
            coverage=sorted(
                {
                    str(theme)
                    for record in chunk
                    for theme in record.get("themes", [])
                }
            ),
        )
        if shard is not None:
            all_files.append(
                {
                    "path": shard["path"],
                    "size": shard["size"],
                    "sha256": shard["sha256"],
                }
            )
            shards.append(shard)

    allusion_catalog_entry, _ = write_entry(
        output_dir,
        "catalogs/allusions.json",
        {
            "records": [
                allusion_catalog_record(record, shard_id)
                for record, shard_id in allusion_records_with_shard
            ]
        },
        kind="allusions",
    )
    all_files.append(allusion_catalog_entry)
    catalogs.append(
        {
            "kind": "allusions",
            **allusion_catalog_entry,
            "recordCount": len(allusions),
        }
    )

    manifest = {
        "schemaVersion": PACK_VERSION,
        "format": "sharded-v1",
        "version": version,
        "totalSize": sum(file["size"] for file in all_files),
        "capabilities": {
            "poetry": True,
            "allusions": True,
            "fullOfflineDownload": True,
        },
        "catalogs": catalogs,
        "shards": sorted(shards, key=lambda entry: entry["id"]),
        "stats": {
            "poetryRecords": len(materials),
            "poetryShards": (len(materials) + poetry_shard_size - 1)
            // poetry_shard_size,
            "allusionRecords": len(allusions),
            "allusionShards": (len(allusions) + allusion_shard_size - 1)
            // allusion_shard_size,
        },
    }
    (output_dir / "manifest.json").write_bytes(canonical_json(manifest))
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser(description="Build a sharded Zhuoju data pack.")
    parser.add_argument("--materials", type=Path, required=True)
    parser.add_argument("--allusions", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--poetry-shard-size", type=int, default=5000)
    parser.add_argument("--allusion-shard-size", type=int, default=100)
    args = parser.parse_args()
    manifest = build_sharded_pack(
        materials_path=args.materials,
        allusions_path=args.allusions,
        output_dir=args.output,
        version=args.version,
        poetry_shard_size=args.poetry_shard_size,
        allusion_shard_size=args.allusion_shard_size,
    )
    print(
        json.dumps(
            {
                "version": manifest["version"],
                "stats": manifest["stats"],
                "totalSize": manifest["totalSize"],
            },
            ensure_ascii=False,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
