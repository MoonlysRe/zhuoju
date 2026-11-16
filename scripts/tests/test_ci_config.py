from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]


def test_ci_workflow_has_required_jobs_and_postgres_vector_service() -> None:
    workflow = yaml.load(
        (ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8"),
        Loader=yaml.BaseLoader,
    )
    steps = workflow["jobs"]["verify"]["steps"]
    commands = "\n".join(str(step.get("run", "")) for step in steps)

    assert workflow["on"]["pull_request"] is not None
    assert "pnpm lens" not in commands
    for required in ("pnpm lint", "pnpm typecheck", "pnpm test", "pnpm build"):
        assert required in commands
    assert "pytest" in commands
    assert "ruff check" in commands
    assert "playwright test" in commands
    assert workflow["jobs"]["verify"]["services"]["postgres"]["image"].startswith(
        "pgvector/pgvector:"
    )


def test_dockerfile_uses_non_root_user() -> None:
    dockerfile = (ROOT / "apps" / "api" / "Dockerfile").read_text(encoding="utf-8")
    assert "USER " in dockerfile
    assert "root" not in dockerfile.split("USER ", 1)[1].splitlines()[0]


def test_deploy_workflow_is_manual_and_requires_secrets() -> None:
    workflow = yaml.load(
        (ROOT / ".github" / "workflows" / "deploy.yml").read_text(encoding="utf-8"),
        Loader=yaml.BaseLoader,
    )
    assert "workflow_dispatch" in workflow["on"]
    text = str(workflow)
    assert "TENCENTCLOUD_SECRET_ID" in text
    assert "TENCENTCLOUD_SECRET_KEY" in text
