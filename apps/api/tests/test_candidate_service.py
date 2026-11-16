import pytest
from pydantic import ValidationError

from app.schemas.candidates import CandidateItem, CandidateResponse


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
