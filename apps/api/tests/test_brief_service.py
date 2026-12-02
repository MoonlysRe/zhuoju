import pytest

from app.schemas.brief import BriefRequest, BriefResponse
from app.services.brief_service import BriefService


class FakeLlm:
    async def complete_json(self, config, *, messages, schema, timeout=90.0):
        assert "不得写最终诗句" in messages[0]["content"]
        return {
            "brief": {
                "rawInputs": ["秋江晚归"],
                "theme": "秋江",
                "mustInclude": [],
                "forbidden": [],
                "notes": "",
            },
            "suggestedForm": "qijue",
            "formReason": "四句七言更舒展",
            "questions": [
                {
                    "prompt": "秋江晚归更要写归舟，还是写岸边等候？",
                    "options": ["归舟", "岸边等候"],
                    "whyItMatters": "它决定诗的主体位置和情绪距离。",
                },
                {
                    "prompt": "结尾应该回到灯，还是完全离开岸边？",
                    "options": ["回到灯", "离开岸边"],
                    "whyItMatters": "它决定结尾的空间和余味。",
                },
            ],
            "routes": [
                {
                    "kind": "safe",
                    "title": "稳妥",
                    "structure": "先景后情",
                    "materialDirections": ["江", "雁"],
                    "risk": "常见",
                },
                {
                    "kind": "novel",
                    "title": "创新",
                    "structure": "以静写动",
                    "materialDirections": ["暮色", "灯"],
                    "risk": "线索较多",
                },
                {
                    "kind": "contrarian",
                    "title": "反向",
                    "structure": "归宿反写离别",
                    "materialDirections": ["归舟"],
                    "risk": "转折需解释",
                },
            ],
            "evidenceIds": [],
        }


class FakeConstraintLlm(FakeLlm):
    async def complete_json(self, config, *, messages, schema, timeout=90.0):
        output = await super().complete_json(
            config,
            messages=messages,
            schema=schema,
            timeout=timeout,
        )
        output["brief"].update(
            {
                "mustInclude": [
                    "保留“平地—碧霄”的上下空间对照、围绕仰望与被仰望的关系展开"
                ],
                "forbidden": ["不得伪造作者、篇名、卷次或伪原文"],
            }
        )
        return output


@pytest.mark.asyncio
async def test_brief_service_returns_routes_without_poem_lines() -> None:
    service = BriefService(llm=FakeLlm())
    response = await service.parse(
        BriefRequest(input="秋江晚归", suggestedForm="qijue")
    )

    assert isinstance(response, BriefResponse)
    assert len(response.routes) == 3
    assert response.questions[0].options == ["归舟", "岸边等候"]
    assert not hasattr(response, "lines")
    assert "text" not in response.model_dump()


@pytest.mark.asyncio
async def test_brief_service_moves_unrequested_constraints_out_of_literal_fields() -> None:
    service = BriefService(llm=FakeConstraintLlm())
    response = await service.parse(
        BriefRequest(input="几人平地上，看我碧霄中", suggestedForm="wujue")
    )

    assert response.brief.mustInclude == []
    assert response.brief.forbidden == []
    assert "保留“平地—碧霄”" in response.brief.notes
