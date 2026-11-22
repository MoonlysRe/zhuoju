from __future__ import annotations

from scripts.verify_acceptance import (
    determine_blockers,
    parse_status_rows,
    validate_formal_records,
    validate_report_text,
)


def status_table(task_30_status: str = "BLOCKED_EXTERNAL") -> str:
    rows = [
        f"| {index} | Task {index} | PASS | `abcdef0` | evidence |"
        for index in range(1, 30)
    ]
    rows.append(f"| 30 | Final | {task_30_status} | `abcdef0` | K5 |")
    rows.extend(
        f"| K{index} | Gate {index} | PASS | report |"
        for index in range(1, 5)
    )
    rows.append(f"| K5 | Release | {task_30_status} | report |")
    return "\n".join(rows)


def test_execution_status_rejects_pending_or_in_progress() -> None:
    pending_rows, pending_errors = parse_status_rows(status_table("PENDING"))
    in_progress_rows, in_progress_errors = parse_status_rows(status_table("IN_PROGRESS"))

    assert pending_rows["30"] == "PENDING"
    assert in_progress_rows["30"] == "IN_PROGRESS"
    assert any("PENDING" in error for error in pending_errors)
    assert any("IN_PROGRESS" in error for error in in_progress_errors)


def test_k_report_requires_commit_commands_exit_codes_and_results() -> None:
    errors = validate_report_text("K5", "- 状态：BLOCKED_EXTERNAL\n")

    assert any("commit" in error for error in errors)
    assert any("命令" in error for error in errors)
    assert any("退出码" in error for error in errors)
    assert any("结果" in error for error in errors)


def test_ai_association_and_unverified_primary_are_rejected() -> None:
    records = [
        {
            "id": "ai-as-primary",
            "originalText": "测试原文",
            "sourceName": "测试来源",
            "sourceUrl": "not-a-url",
            "sourceTier": "primary",
            "verifiedAt": "2026-11-17T00:00:00+08:00",
            "sourceHash": "not-a-hash",
            "creationMethod": "ai_candidate_unverified",
        }
    ]

    errors = validate_formal_records(records)

    assert any("HTTP(S)" in error for error in errors)
    assert any("sourceHash" in error for error in errors)
    assert any("AI association" in error for error in errors)


def test_nested_origin_is_accepted_for_structured_allusions() -> None:
    record = {
        "id": "verified-nested",
        "status": "verified",
        "creationMethod": "machine_extracted_verified",
        "origin": {
            "originalText": "测试原文",
            "sourceName": "固定二级来源",
            "sourceUrl": "https://example.org/source",
            "sourceTier": "secondary",
            "sourceHash": "a" * 64,
            "verifiedAt": "2026-11-22T00:00:00Z",
        },
    }

    assert validate_formal_records([record]) == []


def test_material_external_blockers_are_reported(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("TEST_DATABASE_URL", raising=False)
    rows = {"12": "BLOCKED_EXTERNAL", "30": "BLOCKED_EXTERNAL", "K5": "BLOCKED_EXTERNAL"}

    blockers = determine_blockers(
        tmp_path,
        rows,
        records=[],
        k5_text="",
    )

    assert any("execution-status external blockers" in blocker for blocker in blockers)
    assert any("formal allusion" in blocker for blocker in blockers)
    assert any("manifest" in blocker for blocker in blockers)
    assert any("PostgreSQL" in blocker for blocker in blockers)
    assert any("real-user" in blocker for blocker in blockers)


def test_sharded_pack_manifest_clears_only_the_manifest_blocker(
    tmp_path, monkeypatch
) -> None:
    monkeypatch.setenv("TEST_DATABASE_URL", "postgresql://test")
    manifest = tmp_path / "data/generated/sharded-pack/manifest.json"
    manifest.parent.mkdir(parents=True)
    manifest.write_text("{}", encoding="utf-8")

    blockers = determine_blockers(
        tmp_path,
        {},
        records=[{"id": f"allusion-{index}"} for index in range(300)],
        k5_text="真实用户测试：未执行",
    )

    assert not any("manifest" in blocker for blocker in blockers)
