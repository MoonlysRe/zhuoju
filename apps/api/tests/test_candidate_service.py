import pytest
from pydantic import ValidationError

from app.schemas.candidates import (
    CandidateItem,
    CandidateRequest,
    CandidateResponse,
)
from app.services.candidate_service import CandidateService


def item(text: str, route: str) -> CandidateItem:
    return CandidateItem(
        text=text,
        route=route,
        reason="test",
        constraintState="valid",
        evidenceIds=[],
        isAiAssociation=False,
    )


def test_candidate_response_requires_exact_route_quotas() -> None:
    valid = CandidateResponse(
        candidates=(
            [item(f"稳{i}", "safe") for i in range(4)]
            + [item(f"新{i}", "novel") for i in range(2)]
            + [item(f"反{i}", "contrarian") for i in range(2)]
        )
    )

    assert len(valid.candidates) == 8

    with pytest.raises(ValidationError):
        CandidateResponse(
            candidates=(
                [item(f"稳{i}", "safe") for i in range(4)]
                + [item("新0", "novel"), item("新0", "novel")]
                + [item(f"反{i}", "contrarian") for i in range(2)]
            )
        )


def test_candidate_requires_one_line_reason_and_constraint_state() -> None:
    with pytest.raises(ValidationError):
        CandidateItem(
            text="候选",
            route="safe",
            reason="",
            constraintState="valid",
            evidenceIds=[],
            isAiAssociation=False,
        )


def test_candidate_request_accepts_optional_avoid_routes() -> None:
    request = CandidateRequest(
        level="line",
        form="qijue",
        lineIndex=0,
        currentText="",
        avoidRoutes=["safe", "novel"],
    )

    assert request.avoidRoutes == ["safe", "novel"]


class CandidateLlm:
    async def complete_json(self, config, *, messages, schema, timeout=90.0):
        return CandidateResponse(
            candidates=(
                [item(f"春风又绿江南{i}", "safe") for i in range(4)]
                + [item(f"残荷听雨晚风{i}", "novel") for i in range(2)]
                + [item(f"枯叶无声入夜{i}", "contrarian") for i in range(2)]
            )
        ).model_dump()


class CapturingCandidateLlm(CandidateLlm):
    def __init__(self) -> None:
        self.messages: list[dict[str, str]] | None = None

    async def complete_json(self, config, *, messages, schema, timeout=90.0):
        self.messages = messages
        return await super().complete_json(
            config,
            messages=messages,
            schema=schema,
            timeout=timeout,
        )


@pytest.mark.asyncio
async def test_blank_qijue_line_accepts_full_width_candidates() -> None:
    service = CandidateService(CandidateLlm())
    response = await service.generate(
        CandidateRequest(
            level="line",
            form="qijue",
            lineIndex=0,
            currentText="",
        )
    )

    assert all(
        candidate.constraintState == "valid"
        for candidate in response.candidates
    )


@pytest.mark.asyncio
async def test_candidate_prompt_forwards_avoid_routes_with_exact_quota_fallback() -> None:
    llm = CapturingCandidateLlm()
    await CandidateService(llm).generate(
        CandidateRequest(
            level="line",
            form="qijue",
            lineIndex=0,
            currentText="",
            avoidRoutes=["safe"],
        )
    )

    assert llm.messages is not None
    system_prompt = llm.messages[0]["content"]
    user_payload = llm.messages[1]["content"]
    assert "avoidRoutes" in system_prompt
    assert "避开" in system_prompt
    assert "8" in system_prompt
    assert "唯一" in system_prompt
    assert '"avoidRoutes":["safe"]' in user_payload
