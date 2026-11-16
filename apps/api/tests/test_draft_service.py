import pytest
from pydantic import ValidationError

from app.schemas.drafts import DraftLock, DraftRequest, DraftResponse, DraftVariant
from app.services.draft_service import DraftService
from app.services.llm.base import ModelOutputInvalid


class FakeLlm:
    def __init__(self, lines: list[str]) -> None:
        self.lines = lines

    async def complete_json(self, config, *, messages, schema, timeout=90.0):
        return {
            "variants": [
                {
                    "kind": kind,
                    "lines": self.lines,
                    "rationale": kind,
                }
                for kind in ("safe", "novel", "contrarian")
            ]
        }


def request() -> DraftRequest:
    return DraftRequest(
        form="qijue",
        currentLines=["秋色满江天欲暮", "", "", ""],
        mustInclude=[],
        forbidden=[],
        selectedEvidenceIds=[],
        allowMaterialExpansion=False,
    )


def test_draft_response_requires_three_unique_kinds() -> None:
    valid = DraftResponse(
        variants=[
            DraftVariant(kind=kind, lines=["一二三四五六七"] * 4, rationale="r")
            for kind in ("safe", "novel", "contrarian")
        ]
    )
    assert len(valid.variants) == 3

    with pytest.raises(ValidationError):
        DraftResponse(
            variants=[
                DraftVariant(kind="safe", lines=["一二三四五六七"] * 4, rationale="r"),
                DraftVariant(kind="safe", lines=["二三四五六七八"] * 4, rationale="r"),
                DraftVariant(kind="contrarian", lines=["三四五六七八九"] * 4, rationale="r"),
            ]
        )


@pytest.mark.asyncio
async def test_draft_service_rejects_wrong_line_count_or_length() -> None:
    service = DraftService(FakeLlm(["七个汉字的一句"] * 3))

    with pytest.raises(ModelOutputInvalid):
        await service.generate(request())


@pytest.mark.asyncio
async def test_draft_service_accepts_complete_three_drafts() -> None:
    service = DraftService(FakeLlm(["一二三四五六七"] * 4))

    result = await service.generate(request())

    assert {variant.kind for variant in result.variants} == {
        "safe",
        "novel",
        "contrarian",
    }


@pytest.mark.asyncio
async def test_draft_service_rejects_locked_content_changes() -> None:
    locked_request = request().model_copy(
        update={
            "locks": [DraftLock(lineIndex=0, start=0, end=1)]
        }
    )
    service = DraftService(FakeLlm(["一二三四五六七"] * 4))

    with pytest.raises(ModelOutputInvalid):
        await service.generate(locked_request)
