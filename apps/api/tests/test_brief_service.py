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


@pytest.mark.asyncio
async def test_brief_service_returns_routes_without_poem_lines() -> None:
    service = BriefService(llm=FakeLlm())
    response = await service.parse(
        BriefRequest(input="秋江晚归", suggestedForm="qijue")
    )

    assert isinstance(response, BriefResponse)
    assert len(response.routes) == 3
    assert not hasattr(response, "lines")
    assert "text" not in response.model_dump()
