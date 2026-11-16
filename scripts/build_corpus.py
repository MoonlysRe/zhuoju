from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
from typing import Any

ALLOWED_DYNASTY_MARKERS = {
    "先秦",
    "秦",
    "汉",
    "魏晋",
    "南北朝",
    "隋",
    "唐",
    "五代",
    "宋",
    "辽",
    "金",
    "元",
    "明",
    "清",
}

BLOCKED_DYNASTY_MARKERS = {"现代", "当代", "民国", "近现代"}


def is_allowed_dynasty(dynasty: str) -> bool:
    normalized = dynasty.strip()
    if not normalized or any(marker in normalized for marker in BLOCKED_DYNASTY_MARKERS):
        return False
    return any(marker in normalized for marker in ALLOWED_DYNASTY_MARKERS)


def _stable_id(record: dict[str, Any]) -> str:
    identity = "\x1f".join(
        [
            str(record.get("dynasty", "")),
            str(record.get("author", "")),
            str(record.get("title", "")),
            "\n".join(str(line) for line in record.get("lines", [])),
        ]
    )
    return hashlib.sha256(identity.encode("utf-8")).hexdigest()[:24]


def build_corpus(
    records: list[dict[str, Any]],
    *,
    data_version: str,
) -> list[dict[str, Any]]:
    normalized: list[dict[str, Any]] = []
    for record in records:
        dynasty = str(record.get("dynasty", ""))
        if not is_allowed_dynasty(dynasty):
            continue

        lines = [str(line).strip() for line in record.get("lines", []) if str(line).strip()]
        title = str(record.get("title", "")).strip()
        source_name = str(record.get("sourceName", "")).strip()
        if not lines or not title or not source_name:
            continue

        normalized_record = {
            "id": f"poem-{_stable_id(record)}",
            "title": title,
            "author": str(record.get("author", "")).strip(),
            "dynasty": dynasty.strip(),
            "lines": lines,
            "sourceName": source_name,
            "dataVersion": data_version,
        }
        normalized.append(normalized_record)

    return sorted(
        normalized,
        key=lambda item: (
            item["dynasty"],
            item["author"],
            item["title"],
            item["id"],
        ),
    )


def _load_records(path: Path) -> list[dict[str, Any]]:
    if path.suffix == ".jsonl":
        return [
            json.loads(line)
            for line in path.read_text(encoding="utf-8").splitlines()
            if line.strip()
        ]
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, list):
        raise TypeError(f"{path} must contain a JSON array")
    return payload


def main() -> int:
    parser = argparse.ArgumentParser(description="Build a deterministic Zhuoju corpus.")
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--version", required=True)
    args = parser.parse_args()

    records = _load_records(args.input)
    corpus = build_corpus(records, data_version=args.version)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        "\n".join(json.dumps(record, ensure_ascii=False, sort_keys=True) for record in corpus)
        + ("\n" if corpus else ""),
        encoding="utf-8",
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
