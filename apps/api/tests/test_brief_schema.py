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
            },
            {
                "prompt": "灯应该留在屋内，还是被带回夜路？",
                "options": ["留在屋内", "带回夜路"],
                "whyItMatters": "它决定结尾的空间。",
            },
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


def question(index: int) -> dict[str, object]:
    return {
        "prompt": f"问题 {index}",
        "options": [f"选项 {index}A", f"选项 {index}B"],
        "whyItMatters": "用于确认一个独立维度。",
    }


def test_response_accepts_five_questions() -> None:
    response = BriefResponse(
        brief={
            "rawInputs": ["多个意象的复杂立意"],
            "mustInclude": [],
            "forbidden": [],
            "notes": "",
        },
        suggestedForm="qilv",
        formReason="需要八句展开。",
        questions=[question(index) for index in range(5)],
        routes=[route("safe"), route("novel"), route("contrarian")],
        evidenceIds=[],
    )

    assert len(response.questions) == 5


def test_response_rejects_more_than_five_questions() -> None:
    with pytest.raises(ValidationError):
        BriefResponse(
            brief={
                "rawInputs": ["过多问题"],
                "mustInclude": [],
                "forbidden": [],
                "notes": "",
            },
            suggestedForm="qijue",
            formReason="测试。",
            questions=[question(index) for index in range(6)],
            routes=[route("safe"), route("novel"), route("contrarian")],
            evidenceIds=[],
        )
