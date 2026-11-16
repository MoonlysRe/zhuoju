import pytest
from pydantic import ValidationError

from app.schemas.critique import CritiqueResponse


def test_critique_has_six_dimensions_and_no_total_score() -> None:
    report = CritiqueResponse(
        meaning="意脉清楚",
        structure="起承转合完整",
        imagery="意象一致",
        language="炼字可再推敲",
        allusion="无未标注集句",
        form="有一处需人工确认",
    )
    assert set(report.model_dump()) == {
        "meaning",
        "structure",
        "imagery",
        "language",
        "allusion",
        "form",
    }

    with pytest.raises(ValidationError):
        CritiqueResponse(
            meaning="a",
            structure="b",
            imagery="c",
            language="d",
            allusion="e",
            form="f",
            score=90,
        )
