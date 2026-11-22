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


class SequenceLlm:
    def __init__(self, outputs: list[list[str]]) -> None:
        self.outputs = outputs
        self.calls = 0

    async def complete_json(self, config, *, messages, schema, timeout=90.0):
        lines = self.outputs[min(self.calls, len(self.outputs) - 1)]
        self.calls += 1
        return {
            "variants": [
                {
                    "kind": kind,
                    "lines": lines,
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
async def test_draft_service_removes_poem_punctuation_before_layout_validation() -> None:
    service = DraftService(FakeLlm(["一二三四五六七，"] * 4))

    result = await service.generate(request())

    assert result.variants[0].lines == ["一二三四五六七"] * 4


@pytest.mark.asyncio
async def test_draft_service_retries_once_when_form_layout_is_invalid() -> None:
    llm = SequenceLlm(
        [
            ["一二三四五", "一二三四五", "一二三四五"],
            ["一二三四五六七"] * 4,
        ]
    )
    service = DraftService(llm)

    result = await service.generate(request())

    assert llm.calls == 2
    assert result.variants[0].lines == ["一二三四五六七"] * 4


@pytest.mark.asyncio
async def test_draft_service_ignores_constraints_that_cannot_fit_a_line() -> None:
    legacy_request = request().model_copy(
        update={
            "mustInclude": [
                "保留“平地—碧霄”的上下空间对照、围绕仰望与被仰望的关系展开"
            ]
        }
    )
    service = DraftService(FakeLlm(["一二三四五六七"] * 4))

    result = await service.generate(legacy_request)

    assert len(result.variants) == 3


@pytest.mark.asyncio
async def test_draft_service_reports_missing_literal_constraint_in_chinese() -> None:
    constrained_request = request().model_copy(update={"mustInclude": ["明月"]})
    service = DraftService(FakeLlm(["一二三四五六七"] * 4))

    with pytest.raises(ModelOutputInvalid, match="必含词"):
        await service.generate(constrained_request)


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
