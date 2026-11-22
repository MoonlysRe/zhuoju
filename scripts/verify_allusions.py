from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

FORMAL_SOURCE_TIERS = {"primary", "secondary"}
ALLUSION_STATUSES = {"verified", "candidate", "ai_association"}
HEX_64 = re.compile(r"^[0-9a-f]{64}$")


def _required_text(record: dict[str, Any], field: str, label: str) -> list[str]:
    if not str(record.get(field, "")).strip():
        return [f"{label}: {field} is required"]
    return []


def _string_list(
    record: dict[str, Any], field: str, label: str, *, required: bool
) -> list[str]:
    value = record.get(field)
    if value is None and not required:
        return []
    if not isinstance(value, list) or not all(
        isinstance(item, str) and item.strip() for item in value
    ):
        return [f"{label}: {field} must be a non-empty string array"]
    return []


def _valid_http_url(value: str) -> bool:
    parsed = urlparse(value)
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)


def _validate_origin(record_id: str, origin: Any) -> list[str]:
    errors: list[str] = []
    if not isinstance(origin, dict):
        return [f"{record_id}: verified origin is required"]

    for field in (
        "originalText",
        "sourceName",
        "sourceUrl",
        "sourceTier",
        "sourceHash",
        "verifiedAt",
        "dataVersion",
    ):
        if not str(origin.get(field, "")).strip():
            errors.append(f"{record_id}: origin.{field} is required")

    if not _valid_http_url(str(origin.get("sourceUrl", ""))):
        errors.append(f"{record_id}: origin.sourceUrl must be an HTTP(S) URL")
    if str(origin.get("sourceTier", "")) not in FORMAL_SOURCE_TIERS:
        errors.append(
            f"{record_id}: origin.sourceTier must be primary or secondary"
        )
    if not HEX_64.fullmatch(str(origin.get("sourceHash", ""))):
        errors.append(
            f"{record_id}: origin.sourceHash must be 64 lowercase hex characters"
        )
    return errors


def _validate_examples(record_id: str, examples: Any) -> list[str]:
    if not isinstance(examples, list) or not examples:
        return [f"{record_id}: verified usage example is required"]
    errors: list[str] = []
    for index, example in enumerate(examples):
        if not isinstance(example, dict) or not str(
            example.get("text", "")
        ).strip():
            errors.append(f"{record_id}: examples[{index}].text is required")
    return errors


def validate_allusion(record: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    record_id = str(record.get("id", "<unknown>"))

    for field in (
        "id",
        "headword",
        "summary",
        "status",
        "creationMethod",
        "dataVersion",
    ):
        errors.extend(_required_text(record, field, record_id))

    for field in ("aliases", "themes", "emotions", "scenes"):
        errors.extend(
            _string_list(record, field, record_id, required=True)
        )
    for field in (
        "poeticUses",
        "seasons",
        "figures",
        "relatedIds",
        "confusableIds",
    ):
        errors.extend(
            _string_list(record, field, record_id, required=False)
        )

    status = str(record.get("status", ""))
    if status not in ALLUSION_STATUSES:
        errors.append(f"{record_id}: status is invalid")
        return errors

    creation_method = str(record.get("creationMethod", ""))
    origin = record.get("origin")
    examples = record.get("examples", [])

    if status == "verified":
        errors.extend(_validate_origin(record_id, origin))
        errors.extend(_validate_examples(record_id, examples))
        errors.extend(_required_text(record, "verifiedAt", record_id))
        if creation_method not in {
            "human_verified",
            "machine_extracted_verified",
            "ai_candidate_verified",
        }:
            errors.append(
                f"{record_id}: verified creationMethod is not allowed"
            )

    if status == "candidate":
        if creation_method == "human_verified":
            errors.append(
                f"{record_id}: candidate cannot claim human verification"
            )
        if origin is not None and not isinstance(origin, dict):
            errors.append(f"{record_id}: candidate origin must be an object")

    if status == "ai_association":
        if origin is not None or examples:
            errors.append(
                f"{record_id}: AI association cannot carry formal origin or examples"
            )
        if creation_method != "ai_generated":
            errors.append(
                f"{record_id}: AI association creationMethod must be ai_generated"
            )
        if record.get("verifiedAt"):
            errors.append(
                f"{record_id}: AI association cannot carry verifiedAt"
            )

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
    verified_count = sum(
        1 for record in records if record.get("status") == "verified"
    )
    if strict and verified_count < minimum_count:
        errors.append(
            "verified allusion count is "
            f"{verified_count}; strict release requires at least {minimum_count}"
        )
    return errors


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Validate Zhuoju formal allusion records."
    )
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

    verified_count = sum(
        1 for record in records if record.get("status") == "verified"
    )
    print(
        f"Validated {len(records)} allusion records "
        f"({verified_count} verified)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
