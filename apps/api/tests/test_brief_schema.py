import pytest
from pydantic import ValidationError

from app.schemas.brief import BriefResponse, RouteSuggestion


def route(kind: str) -> RouteSuggestion:
    return RouteSuggestion(
        kind=kind,
        title=f"{kind} route",
        structure="起承转合",
        materialDirections=["秋江"],
        risk="常见",
    )


def test_response_has_exactly_three_unique_route_kinds() -> None:
    response = BriefResponse(
        brief={
            "rawInputs": ["秋江晚归"],
            "mustInclude": [],
            "forbidden": [],
            "notes": "",
        },
        suggestedForm="qijue",
        formReason="四句七言",
        questions=[
            {
                "prompt": "孤灯等待的是人，还是一种尚未熄灭的自我？",
                "options": ["等未归之人", "守未熄之志"],
                "whyItMatters": "它决定结尾落在人还是落在自守。",
            }
        ],
        routes=[route("safe"), route("novel"), route("contrarian")],
        evidenceIds=[],
    )

    assert {item.kind for item in response.routes} == {"safe", "novel", "contrarian"}
    assert response.questions[0].options == ["等未归之人", "守未熄之志"]


def test_duplicate_or_missing_route_kind_is_rejected() -> None:
    with pytest.raises(ValidationError):
        BriefResponse(
            brief={
                "rawInputs": ["秋江晚归"],
                "mustInclude": [],
                "forbidden": [],
                "notes": "",
            },
            suggestedForm=None,
            formReason="草稿",
            questions=[],
            routes=[route("safe"), route("safe"), route("contrarian")],
            evidenceIds=[],
        )
