import pytest
from pydantic import ValidationError

from app.main import create_app
from app.schemas.context_evolution import (
    ContextEvolutionPayload,
    ContextEvolutionRequest,
)
from app.services.context_evolution_service import ContextEvolutionService
from app.services.llm.base import ModelOutputInvalid


def base_payload() -> dict[str, object]:
    return {
        "requestId": "request-1",
        "projectId": "project-1",
        "contextRevision": 3,
        "linesVersion": '["秋色","",""]',
        "targets": ["questions"],
        "note": "后来觉得等待的是时间本身。",
        "questionMode": "deepen",
        "seed": "孤灯",
        "brief": {
            "rawInputs": ["秋夜等待"],
            "mustInclude": [],
            "forbidden": [],
            "notes": "",
        },
        "form": "qijue",
        "rhymeBook": "pingshui",
        "lines": ["秋色", "", ""],
        "questionPromptView": [
            {
                "id": "question-1",
                "prompt": "等待的是人还是时间？",
                "options": ["人", "时间"],
                "whyItMatters": "决定结尾落点。",
                "answer": "时间",
                "status": "answered",
                "round": 1,
                "origin": "user",
                "basisRevision": 1,
            }
        ],
        "omittedQuestionCount": 0,
        "directions": [],
        "selectedDirectionId": None,
        "skeleton": [],
        "interpretationPromptView": [],
        "omittedInterpretationCount": 0,
    }


def direction(kind: str, title: str) -> dict[str, object]:
    return {
        "kind": kind,
        "title": title,
        "structure": "起承转合",
        "materialDirections": ["灯"],
        "risk": "不要直说。",
    }


def question() -> dict[str, object]:
    return {
        "prompt": "时间过去以后，留灯这个动作还要保留吗？",
        "options": ["保留", "熄灭"],
        "whyItMatters": "决定结尾是坚持还是放下。",
    }


def test_accepts_multi_target_request() -> None:
    payload = base_payload()
    payload["targets"] = ["directions", "questions"]
    payload["selectedDirectionId"] = "direction-safe"
    request = ContextEvolutionRequest.model_validate(payload)

    assert request.targets == ["directions", "questions"]
    assert request.note == "后来觉得等待的是时间本身。"


def test_rejects_skeleton_without_selected_direction() -> None:
    payload = base_payload()
    payload["targets"] = ["skeleton"]
    del payload["questionMode"]

    with pytest.raises(ValidationError):
        ContextEvolutionRequest.model_validate(payload)


def test_rejects_questions_without_deepen_mode() -> None:
    payload = base_payload()
    del payload["questionMode"]

    with pytest.raises(ValidationError):
        ContextEvolutionRequest.model_validate(payload)


class ValidLlm:
    async def complete_json(self, config, *, messages, schema, timeout=90.0):
        assert "不得替用户选择" in messages[0]["content"]
        return {
            "questions": [question()],
        }


class WrongTargetLlm:
    async def complete_json(self, config, *, messages, schema, timeout=90.0):
        return {
            "directions": [
                direction("safe", "稳妥"),
                direction("novel", "创新"),
                direction("contrarian", "反向"),
            ],
            "questions": [question()],
        }


@pytest.mark.asyncio
async def test_service_adds_response_metadata() -> None:
    service = ContextEvolutionService(ValidLlm())
    response = await service.evolve(
        ContextEvolutionRequest.model_validate(base_payload())
    )

    assert response.requestId == "request-1"
    assert response.revision == 4
    assert response.appliedTargets == ["questions"]
    assert response.questions is not None
    assert len(response.questions) == 1


@pytest.mark.asyncio
async def test_service_rejects_unrequested_targets() -> None:
    service = ContextEvolutionService(WrongTargetLlm())

    with pytest.raises(ModelOutputInvalid):
        await service.evolve(
            ContextEvolutionRequest.model_validate(base_payload())
        )


def test_payload_requires_exact_route_kinds() -> None:
    with pytest.raises(ValidationError):
        ContextEvolutionPayload.model_validate(
            {
                "directions": [
                    direction("safe", "稳妥"),
                    direction("safe", "重复"),
                    direction("contrarian", "反向"),
                ]
            }
        )


def test_app_registers_context_evolution_route() -> None:
    paths = create_app().openapi()["paths"]

    assert "/v1/context/evolve" in paths
