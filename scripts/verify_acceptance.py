from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

ALLOWED_STATUSES = {"SELF_ACCEPTED", "PASS_WITH_LIMITATIONS", "BLOCKED_EXTERNAL"}
STATUS_VALUES = ALLOWED_STATUSES | {"PENDING", "IN_PROGRESS", "PASS"}
K_REPORTS = tuple(f"K{index}" for index in range(1, 6))
REPORT_FILES = {
    "K1": "docs/self-acceptance/K1-local-core.md",
    "K2": "docs/self-acceptance/K2-offline.md",
    "K3": "docs/self-acceptance/K3-retrieval.md",
    "K4": "docs/self-acceptance/K4-ai.md",
    "K5": "docs/self-acceptance/K5-release.md",
}
TEXT_SUFFIXES = {
    "",
    ".css",
    ".html",
    ".js",
    ".json",
    ".lock",
    ".md",
    ".mjs",
    ".ps1",
    ".py",
    ".toml",
    ".ts",
    ".tsx",
    ".txt",
    ".yaml",
    ".yml",
}
SKIP_SCAN_PREFIXES = (
    "apps/",
    "packages/",
    "scripts/",
    "README.md",
    "docs/self-acceptance/",
)
HEX_40 = re.compile(r"^[0-9a-f]{40}$")
SHA256 = re.compile(r"^[0-9a-f]{64}$")
STATUS_ROW = re.compile(
    r"^\|\s*(?P<task>\d+)\s*\|\s*(?P<name>[^|]+)\|\s*"
    r"(?P<status>PASS|BLOCKED_EXTERNAL|PENDING|IN_PROGRESS)\s*\|",
    re.MULTILINE,
)
K_STATUS_ROW = re.compile(
    r"^\|\s*(?P<task>K[1-5])[^|]*\|\s*"
    r"(?P<status>PASS|BLOCKED_EXTERNAL|PENDING|IN_PROGRESS)\s*\|",
    re.MULTILINE,
)
FORMAL_TIERS = {"primary", "secondary"}
PRIVATE_KEY = re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")
TENCENT_SECRET_ID = re.compile(r"\bAKID[0-9A-Za-z]{13,}\b")
MODEL_SECRET = re.compile(r"\bsk-(?:proj-)?[0-9A-Za-z_-]{24,}\b")


@dataclass
class AcceptanceResult:
    status: str | None = None
    errors: list[str] = field(default_factory=list)
    blockers: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.errors


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8") if path.is_file() else ""


def tracked_files(root: Path) -> list[Path]:
    try:
        completed = subprocess.run(
            ["git", "-C", str(root), "ls-files", "-z"],
            check=True,
            capture_output=True,
        )
    except (OSError, subprocess.CalledProcessError):
        return sorted(path for path in root.rglob("*") if path.is_file())
    names = [name for name in completed.stdout.decode("utf-8").split("\0") if name]
    return [root / name for name in names]


def parse_status_rows(status_text: str) -> tuple[dict[str, str], list[str]]:
    rows = {
        match.group("task"): match.group("status")
        for match in STATUS_ROW.finditer(status_text)
    }
    rows.update(
        {
            match.group("task"): match.group("status")
            for match in K_STATUS_ROW.finditer(status_text)
        }
    )
    errors: list[str] = []
    expected_tasks = {str(index) for index in range(1, 31)} | set(K_REPORTS)
    missing = sorted(expected_tasks - set(rows), key=lambda value: (len(value), value))
    if missing:
        errors.append(f"execution-status.md is missing rows: {', '.join(missing)}")
    if any(status in {"PENDING", "IN_PROGRESS"} for status in rows.values()):
        errors.append("execution-status.md still contains PENDING or IN_PROGRESS")
    unknown = sorted(set(rows.values()) - STATUS_VALUES)
    if unknown:
        errors.append(f"execution-status.md contains unknown statuses: {', '.join(unknown)}")
    return rows, errors


def validate_report_text(report_name: str, report_text: str) -> list[str]:
    errors: list[str] = []
    if not report_text.strip():
        return [f"{report_name}: report is empty"]
    if not re.search(r"提交：\s*`[0-9a-f]{7,40}`", report_text):
        errors.append(f"{report_name}: report must record a commit hash")
    for required in ("命令", "退出码", "结果"):
        if required not in report_text:
            errors.append(f"{report_name}: report must record {required}")
    if "状态：" not in report_text:
        errors.append(f"{report_name}: report must record a final status")
    return errors


def validate_k_reports(root: Path) -> tuple[dict[str, str], list[str]]:
    texts: dict[str, str] = {}
    errors: list[str] = []
    for report_name, relative_path in REPORT_FILES.items():
        path = root / relative_path
        text = read_text(path)
        texts[report_name] = text
        errors.extend(validate_report_text(report_name, text))
        if text and not re.search(
            r"状态：(?:SELF_ACCEPTED|PASS_WITH_LIMITATIONS|BLOCKED_EXTERNAL|PASS)",
            text,
        ):
            accepted = sorted(ALLOWED_STATUSES | {"PASS"})
            errors.append(f"{report_name}: status must be one of {accepted}")
    return texts, errors


def load_formal_records(root: Path, result: AcceptanceResult) -> list[dict[str, Any]]:
    path = root / "data/curated/allusions.jsonl"
    if not path.is_file():
        result.blockers.append("formal allusion corpus is missing (requires at least 300)")
        return []
    records: list[dict[str, Any]] = []
    for line_number, line in enumerate(read_text(path).splitlines(), start=1):
        if not line.strip():
            continue
        try:
            value = json.loads(line)
        except json.JSONDecodeError as error:
            result.errors.append(f"allusions.jsonl:{line_number}: invalid JSON: {error}")
            continue
        if not isinstance(value, dict):
            result.errors.append(f"allusions.jsonl:{line_number}: record must be an object")
            continue
        records.append(value)
    if len(records) < 300:
        result.blockers.append(f"formal allusion count is {len(records)}/300")
    return records


def validate_formal_records(records: list[dict[str, Any]]) -> list[str]:
    errors: list[str] = []
    for index, record in enumerate(records, start=1):
        record_id = str(record.get("id") or f"record-{index}")
        nested_origin = record.get("origin")
        source = (
            nested_origin
            if isinstance(nested_origin, dict)
            else record
        )
        tier = str(source.get("sourceTier", ""))
        if tier not in FORMAL_TIERS:
            errors.append(f"{record_id}: formal sourceTier must be primary or secondary")
            continue
        for field_name in ("originalText", "sourceName", "sourceUrl", "verifiedAt"):
            if not str(source.get(field_name, "")).strip():
                errors.append(f"{record_id}: {field_name} is required")
        parsed_url = urlparse(str(source.get("sourceUrl", "")))
        if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
            errors.append(f"{record_id}: sourceUrl must be an HTTP(S) URL")
        if tier == "primary" and not SHA256.fullmatch(
            str(source.get("sourceHash", ""))
        ):
            errors.append(f"{record_id}: primary sourceHash must be 64 lowercase hex")
        creation_method = str(record.get("creationMethod", "")).lower()
        if "ai" in creation_method or record.get("isAiSummary") is True:
            errors.append(f"{record_id}: AI association cannot enter formal evidence")
    return errors


def validate_sources(root: Path) -> list[str]:
    errors: list[str] = []
    sources_path = root / "data/sources.lock.json"
    notices_path = root / "THIRD_PARTY_NOTICES.md"
    try:
        sources = json.loads(read_text(sources_path))
    except json.JSONDecodeError as error:
        return [f"data/sources.lock.json is invalid: {error}"]
    notices = read_text(notices_path)
    if not notices.strip():
        return ["THIRD_PARTY_NOTICES.md is missing or empty"]
    entries = sources.get("sources", []) if isinstance(sources, dict) else []
    if not isinstance(entries, list) or not entries:
        return ["data/sources.lock.json contains no sources"]
    for entry in entries:
        if not isinstance(entry, dict):
            errors.append("source lock entry must be an object")
            continue
        repository = str(entry.get("repository", ""))
        commit = str(entry.get("commit", ""))
        license_name = str(entry.get("license", ""))
        if repository == "rococostudio/Allusion_detection":
            errors.append("unlicensed rococostudio/Allusion_detection data is prohibited")
        if not HEX_40.fullmatch(commit):
            errors.append(f"{repository}: source commit must be a 40-character SHA")
        if not license_name:
            errors.append(f"{repository}: source license is required")
        if repository not in notices or commit not in notices:
            errors.append(f"{repository}: repository and fixed commit must appear in notices")
    return errors


def validate_no_placeholders_or_skips(root: Path) -> list[str]:
    errors: list[str] = []
    for path in tracked_files(root):
        relative = path.relative_to(root).as_posix()
        if not relative.startswith(SKIP_SCAN_PREFIXES):
            continue
        if relative == "scripts/verify_acceptance.py":
            continue
        if not path.is_file() or path.stat().st_size > 1_000_000:
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        if re.search(r"\b(?:TODO|TBD)\b", text):
            errors.append(f"{relative}: contains TODO/TBD placeholder")
        if re.search(r"\btest\.skip\b", text):
            errors.append(f"{relative}: contains test.skip")
        if "pytest.mark.skip" in text and "reason=" not in text:
            errors.append(f"{relative}: pytest skip has no explicit reason")
    return errors


def validate_secret_files(root: Path) -> list[str]:
    errors: list[str] = []
    for path in tracked_files(root):
        relative = path.relative_to(root)
        name = path.name
        if (name == ".env" or name.startswith(".env.")) and name != ".env.example":
            errors.append(f"{relative.as_posix()}: environment file must not be committed")
        if name in {"id_rsa", "id_ed25519"} or path.suffix.lower() in {
            ".pem",
            ".key",
            ".p12",
            ".pfx",
        }:
            errors.append(f"{relative.as_posix()}: private key material must not be committed")
        if path.suffix.lower() not in TEXT_SUFFIXES or not path.is_file():
            continue
        if path.stat().st_size > 1_000_000:
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        if PRIVATE_KEY.search(text):
            errors.append(f"{relative.as_posix()}: appears to contain a private key")
        if TENCENT_SECRET_ID.search(text):
            errors.append(f"{relative.as_posix()}: appears to contain a Tencent Secret ID")
        if MODEL_SECRET.search(text):
            errors.append(f"{relative.as_posix()}: appears to contain a model API key")
    return errors


def validate_required_docs(root: Path, report_texts: dict[str, str]) -> list[str]:
    errors: list[str] = []
    required = (
        "README.md",
        "docs/test-report.md",
        "docs/release-notes.md",
        "docs/known-limitations.md",
        "docs/data-provenance.md",
        "docs/privacy.md",
        "docs/deployment.md",
    )
    for relative in required:
        if not (root / relative).is_file():
            errors.append(f"missing required release document: {relative}")
    k5 = report_texts.get("K5", "")
    known_limitations = read_text(root / "docs/known-limitations.md")
    combined = f"{k5}\n{known_limitations}"
    required_topics = (
        ("正式典故", "离线数据包"),
        ("PostgreSQL", "pgvector", "pg_trgm"),
        ("线上部署",),
        ("真实用户测试", "7/10"),
    )
    for topic_group in required_topics:
        if not all(topic in combined for topic in topic_group):
            errors.append(
                "K5/known-limitations must document: " + ", ".join(topic_group)
            )
    return errors


def determine_blockers(
    root: Path,
    rows: dict[str, str],
    records: list[dict[str, Any]],
    k5_text: str,
) -> list[str]:
    blockers: list[str] = []
    blocked_tasks = sorted(
        (task for task, status in rows.items() if status == "BLOCKED_EXTERNAL"),
        key=lambda value: (not value.startswith("K"), len(value), value),
    )
    if blocked_tasks:
        blockers.append("execution-status external blockers: " + ", ".join(blocked_tasks))
    if len(records) < 300:
        blockers.append(f"formal allusions {len(records)}/300")
    if not any(
        (root / path).is_file()
        for path in (
            "data/generated/manifest.json",
            "data/generated/sharded-pack/manifest.json",
        )
    ):
        blockers.append("formal offline manifest is missing")
    if not os.getenv("TEST_DATABASE_URL"):
        blockers.append("TEST_DATABASE_URL is not set; live PostgreSQL integration did not run")
    if "真实用户测试：未执行" not in k5_text:
        blockers.append("real-user 7/10 acceptance test has not run")
    return blockers


def verify_acceptance(root: Path, *, require_accepted: bool = False) -> AcceptanceResult:
    result = AcceptanceResult()
    status_text = read_text(root / "docs/execution-status.md")
    rows, status_errors = parse_status_rows(status_text)
    result.errors.extend(status_errors)
    report_texts, report_errors = validate_k_reports(root)
    result.errors.extend(report_errors)
    result.errors.extend(validate_required_docs(root, report_texts))
    result.errors.extend(validate_no_placeholders_or_skips(root))
    result.errors.extend(validate_secret_files(root))
    result.errors.extend(validate_sources(root))

    records = load_formal_records(root, result)
    result.errors.extend(validate_formal_records(records))

    k5_text = report_texts.get("K5", "")
    status_matches = re.findall(
        r"状态：(SELF_ACCEPTED|PASS_WITH_LIMITATIONS|BLOCKED_EXTERNAL)",
        k5_text,
    )
    if status_matches:
        result.status = status_matches[0]
    else:
        result.errors.append("K5 must declare an allowed final acceptance status")

    task30_status = rows.get("30")
    k5_status = rows.get("K5")
    if result.status and task30_status != result.status:
        result.errors.append("Task 30 status must match the K5 report")
    if result.status and k5_status != result.status:
        result.errors.append("K5 table status must match the K5 report")

    result.blockers.extend(determine_blockers(root, rows, records, k5_text))
    if result.status == "SELF_ACCEPTED" and result.blockers:
        result.errors.append("SELF_ACCEPTED cannot be declared while external blockers exist")
    if result.status == "PASS_WITH_LIMITATIONS" and result.blockers:
        result.errors.append("material external blockers require BLOCKED_EXTERNAL")
    if result.status == "BLOCKED_EXTERNAL" and not result.blockers:
        result.errors.append("BLOCKED_EXTERNAL is declared but no blocker was found")
    if require_accepted and result.status != "SELF_ACCEPTED":
        result.errors.append("release-ready gate requires SELF_ACCEPTED")
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Zhuoju release acceptance evidence.")
    parser.add_argument(
        "--root",
        type=Path,
        default=Path(__file__).resolve().parents[1],
        help="Repository root. Defaults to the parent of scripts/.",
    )
    parser.add_argument(
        "--require-accepted",
        action="store_true",
        help="Fail unless the final verdict is SELF_ACCEPTED.",
    )
    args = parser.parse_args()
    result = verify_acceptance(args.root.resolve(), require_accepted=args.require_accepted)

    if result.errors:
        print("Acceptance evidence is invalid:")
        for error in result.errors:
            print(f"- {error}")
        return 1

    print(f"Acceptance evidence is valid. Verdict: {result.status}")
    for blocker in result.blockers:
        print(f"- BLOCKED: {blocker}")
    for warning in result.warnings:
        print(f"- WARNING: {warning}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
