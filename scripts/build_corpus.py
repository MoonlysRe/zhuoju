from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path
from typing import Any

WERNER_SOURCE_NAME = "Werneror/Poetry@4cfe49c06858"
WERNER_SOURCE_URL = (
    "https://github.com/Werneror/Poetry/tree/"
    "4cfe49c06858e00d15f84d192fe5294295f79689"
)
CONTENT_SPLIT_PATTERN = re.compile(r"[\n，。！？；：、,.!?;:\s]+")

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
    seen: set[tuple[str, str, str, tuple[str, ...], str, str]] = set()
    for record in records:
        dynasty = str(record.get("dynasty", ""))
        if not is_allowed_dynasty(dynasty):
            continue

        lines = [str(line).strip() for line in record.get("lines", []) if str(line).strip()]
        title = str(record.get("title", "")).strip()
        source_name = str(record.get("sourceName", "")).strip()
        source_url = str(record.get("sourceUrl", "")).strip()
        if not lines or not title or not source_name:
            continue

        identity = (
            dynasty.strip(),
            str(record.get("author", "")).strip(),
            title,
            tuple(lines),
            source_name,
            source_url,
        )
        if identity in seen:
            continue
        seen.add(identity)

        normalized_record = {
            "id": f"poem-{_stable_id(record)}",
            "title": title,
            "author": str(record.get("author", "")).strip(),
            "dynasty": dynasty.strip(),
            "lines": lines,
            "sourceName": source_name,
            "dataVersion": data_version,
        }
        if source_url:
            normalized_record["sourceUrl"] = source_url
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


def normalize_poetry_rows(
    rows: list[dict[str, Any]],
    *,
    data_version: str,
) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    for row in rows:
        dynasty = str(row.get("朝代") or row.get("dynasty") or "").strip()
        title = str(row.get("题目") or row.get("title") or "").strip()
        author = str(row.get("作者") or row.get("author") or "").strip()
        content = str(row.get("内容") or row.get("content") or "")
        lines = [
            line
            for line in CONTENT_SPLIT_PATTERN.split(content)
            if line.strip()
        ]
        if not dynasty or not title or not lines:
            continue
        records.append(
            {
                "title": title,
                "author": author,
                "dynasty": dynasty,
                "lines": lines,
                "sourceName": WERNER_SOURCE_NAME,
                "sourceUrl": WERNER_SOURCE_URL,
            }
        )
    return build_corpus(records, data_version=data_version)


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
