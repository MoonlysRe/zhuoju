import pytest
from pydantic import ValidationError

from app.schemas.candidates import CandidateRequest
from app.schemas.critique import CritiqueRequest
from app.schemas.drafts import DraftRequest


def context_payload() -> dict[str, object]:
    return {
        "schemaVersion": 1,
        "revision": 4,
        "stage": "skeleton",
        "seed": "几人平地上，看我碧霄中",
        "answeredQuestions": [
            {
                "prompt": "这首诗要呈现怎样的关系？",
                "answer": "仰望与被仰望",
            }
        ],
        "selectedDirection": {
            "title": "纸鸢乘风",
            "structure": "起于仰望，承以升空，转出操纵，收于自守",
            "materialDirections": ["纸鸢", "长线", "碧霄"],
            "risk": "避免浅直说志",
        },
        "skeleton": [
            {
                "role": "起",
                "purpose": "写平地仰望",
                "materialDirection": "纸鸢",
            }
        ],
        "pinnedReferences": [
            {
                "kind": "corpus_line",
                "text": "幾人平地上",
                "sourceName": "韓熙載 · 句",
                "sourceTier": "secondary",
            }
        ],
    }


def full_context_payload() -> dict[str, object]:
    return {
        **context_payload(),
        "brief": {
            "rawInputs": ["写一首归乡诗"],
            "theme": "归乡无人等候",
            "audience": "写给久别故人",
            "mustInclude": [],
            "forbidden": [],
            "notes": "",
        },
        "form": "qijue",
        "rhymeBook": "pingshui",
        "lockedRanges": [
            {
                "lineIndex": 0,
                "start": 0,
                "end": 2,
                "level": "word",
            }
        ],
        "interpretations": [
            {
                "id": "interpretation-1",
                "text": "后来觉得等待的是时间本身。",
                "createdAt": "2026-11-22T00:00:00.000Z",
                "updateTargets": ["directions", "questions"],
                "requestId": "request-1",
                "status": "applied",
                "appliedTargets": ["directions", "questions"],
            }
        ],
        "omittedInterpretationCount": 2,
        "selectedSources": [
            {
                "id": "source-1",
                "originalText": "春风又绿江南岸",
                "sourceName": "维基文库",
                "sourceUrl": "https://zh.wikisource.org/wiki/泊船瓜洲",
                "sourceTier": "primary",
                "isAiSummary": False,
            }
        ],
    }


def test_all_ai_requests_accept_compact_creation_context() -> None:
    context = context_payload()
    candidate = CandidateRequest(
        level="line",
        form="wujue",
        lineIndex=0,
        currentText="高飞",
        creationContext=context,
    )
    drafts = DraftRequest(
        form="wujue",
        currentLines=["高飞", "", "", ""],
        creationContext=context,
    )
    critique = CritiqueRequest(
        lines=["高飞", "", "", ""],
        creationContext=context,
    )

    assert candidate.creationContext.seed == "几人平地上，看我碧霄中"
    assert drafts.creationContext.selectedDirection.title == "纸鸢乘风"
    assert critique.creationContext.skeleton[0].role == "起"


def test_creation_context_accepts_full_creative_basis() -> None:
    candidate = CandidateRequest(
        level="line",
        form="qijue",
        lineIndex=0,
        currentText="春风",
        creationContext=full_context_payload(),
    )

    assert candidate.creationContext.brief.theme == "归乡无人等候"
    assert candidate.creationContext.brief.audience == "写给久别故人"
    assert candidate.creationContext.form == "qijue"
    assert candidate.creationContext.rhymeBook == "pingshui"
    assert candidate.creationContext.lockedRanges[0].level == "word"
    assert (
        candidate.creationContext.selectedSources[0].originalText
        == "春风又绿江南岸"
    )
    assert candidate.creationContext.selectedSources[0].sourceName == "维基文库"
    assert candidate.creationContext.interpretations[0].status == "applied"
    assert candidate.creationContext.omittedInterpretationCount == 2


def test_creation_context_rejects_non_core_lock_level() -> None:
    context = full_context_payload()
    locked_ranges = context["lockedRanges"]
    assert isinstance(locked_ranges, list)
    locked_range = locked_ranges[0]
    assert isinstance(locked_range, dict)
    locked_range["level"] = "phrase"

    with pytest.raises(ValidationError):
        CandidateRequest(
            level="line",
            form="qijue",
            lineIndex=0,
            currentText="春风",
            creationContext=context,
        )


def test_creation_context_rejects_over_limit_source_url() -> None:
    context = full_context_payload()
    selected_sources = context["selectedSources"]
    assert isinstance(selected_sources, list)
    selected_source = selected_sources[0]
    assert isinstance(selected_source, dict)
    selected_source["sourceUrl"] = "https://zh.wikisource.org/wiki/" + "长" * 2000

    with pytest.raises(ValidationError):
        CritiqueRequest(
            lines=["春风又绿江南岸"],
            creationContext=context,
        )


def test_creation_context_rejects_unknown_fields() -> None:
    context = {
        **context_payload(),
        "hiddenReasoning": "not part of the user-visible context",
    }

    with pytest.raises(ValidationError):
        CandidateRequest(
            level="line",
            form="wujue",
            lineIndex=0,
            currentText="高飞",
            creationContext=context,
        )
