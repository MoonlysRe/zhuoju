from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

FORMAL_SOURCE_TIERS = {"primary", "secondary"}
HEX_64 = re.compile(r"^[0-9a-f]{64}$")


def validate_allusion(record: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    record_id = str(record.get("id", "<unknown>"))

    for field in ("id", "originalText", "sourceName", "verifiedAt", "dataVersion"):
        if not str(record.get(field, "")).strip():
            errors.append(f"{record_id}: {field} is required")

    source_url = str(record.get("sourceUrl", "")).strip()
    parsed_url = urlparse(source_url)
    if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
        errors.append(f"{record_id}: sourceUrl must be an HTTP(S) URL")

    source_tier = str(record.get("sourceTier", ""))
    if source_tier not in FORMAL_SOURCE_TIERS:
        errors.append(f"{record_id}: formal sourceTier must be primary or secondary")

    creation_method = str(record.get("creationMethod", ""))
    if creation_method == "ai_candidate_unverified":
        errors.append(
            f"{record_id}: unverified AI candidate cannot enter a formal evidence tier"
        )

    if source_tier == "primary" and not HEX_64.fullmatch(
        str(record.get("sourceHash", ""))
    ):
        errors.append(f"{record_id}: primary sourceHash must be 64 lowercase hex characters")

    return errors


def load_jsonl(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    return [
        json.loads(line)
        for line in path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]


def validate_allusions(
    records: list[dict[str, Any]],
    *,
    strict: bool,
    minimum_count: int = 300,
) -> list[str]:
    errors = [error for record in records for error in validate_allusion(record)]
    if strict and len(records) < minimum_count:
        errors.append(
            f"formal allusion count is {len(records)}; strict release requires at least {minimum_count}"
        )
    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Zhuoju formal allusion evidence.")
    parser.add_argument(
        "--input",
        type=Path,
        default=Path("data/curated/allusions.jsonl"),
    )
    parser.add_argument("--strict", action="store_true")
    args = parser.parse_args()

    records = load_jsonl(args.input)
    errors = validate_allusions(records, strict=args.strict)
    if errors:
        for error in errors:
            print(error)
        return 1

    print(f"Validated {len(records)} formal allusion records.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
