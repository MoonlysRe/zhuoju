from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

if __package__ in {None, ""}:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.build_sharded_pack import canonical_json, sha256_bytes
from scripts.verify_allusions import load_jsonl, validate_allusions

CATALOG_FIELDS = (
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
)


def _write_json(path: Path, payload: Any) -> dict[str, Any]:
    data = canonical_json(payload)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return {
        "path": path.as_posix().split("/output/", 1)[-1],
        "size": len(data),
        "sha256": sha256_bytes(data),
    }


def build_allusion_index(
    *,
    input_path: Path,
    output_dir: Path,
    shard_size: int,
    data_version: str,
) -> dict[str, Any]:
    if shard_size <= 0:
        raise ValueError("shard_size must be positive")
    records = sorted(load_jsonl(input_path), key=lambda record: str(record["id"]))
    errors = validate_allusions(records, strict=False)
    if errors:
        raise ValueError("; ".join(errors))
    if len({record["id"] for record in records}) != len(records):
        raise ValueError("allusion records contain duplicate id")

    catalog_records: list[dict[str, Any]] = []
    shards: list[dict[str, Any]] = []
    for shard_index, start in enumerate(
        range(0, len(records), shard_size), start=1
    ):
        chunk = records[start : start + shard_size]
        shard_id = f"allusions-{shard_index:05d}"
        relative_path = f"allusions/shard-{shard_index:05d}.json"
        target = output_dir / relative_path
        data = canonical_json({"records": chunk})
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        digest = sha256_bytes(data)
        shards.append(
            {
                "id": shard_id,
                "kind": "allusions",
                "path": relative_path,
                "size": len(data),
                "sha256": digest,
                "contentHash": digest,
                "coverage": sorted({str(record.get("category", "")) for record in chunk}),
            }
        )
        for record in chunk:
            entry = {
                field: record[field]
                for field in CATALOG_FIELDS
                if field in record
            }
            origin = record.get("origin")
            if isinstance(origin, dict):
                entry["sourceName"] = origin.get("sourceName", "")
                entry["sourceUrl"] = origin.get("sourceUrl", "")
                entry["sourceTier"] = origin.get("sourceTier", "")
            entry["shardId"] = shard_id
            catalog_records.append(entry)

    catalog_path = output_dir / "catalogs/allusions.json"
    catalog_data = canonical_json({"records": catalog_records})
    catalog_path.parent.mkdir(parents=True, exist_ok=True)
    catalog_path.write_bytes(catalog_data)
    catalog = {
        "kind": "allusions",
        "path": "catalogs/allusions.json",
        "size": len(catalog_data),
        "sha256": sha256_bytes(catalog_data),
        "recordCount": len(records),
    }
    manifest = {
        "dataVersion": data_version,
        "recordCount": len(records),
        "verifiedCount": sum(
            1 for record in records if record["status"] == "verified"
        ),
        "catalogs": [catalog],
        "shards": shards,
    }
    (output_dir / "manifest.json").write_bytes(canonical_json(manifest))
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Build the Zhuoju allusion catalog and detail shards."
    )
    parser.add_argument(
        "--input",
        type=Path,
        default=Path("data/curated/allusions.jsonl"),
    )
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--shard-size", type=int, default=100)
    parser.add_argument("--version", required=True)
    args = parser.parse_args()
    manifest = build_allusion_index(
        input_path=args.input,
        output_dir=args.output,
        shard_size=args.shard_size,
        data_version=args.version,
    )
    print(
        json.dumps(
            {
                "records": manifest["recordCount"],
                "verified": manifest["verifiedCount"],
                "shards": len(manifest["shards"]),
            },
            ensure_ascii=False,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
