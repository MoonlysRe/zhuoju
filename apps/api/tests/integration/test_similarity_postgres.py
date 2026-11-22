import os

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.db.models import Poem, PoemLine, SourceDataset
from app.schemas.similarity import SimilarityRequest
from app.services.similarity_service import SimilarityService, select_fragments

pytestmark = pytest.mark.skipif(
    not os.getenv("TEST_DATABASE_URL"),
    reason="TEST_DATABASE_URL is required for the PostgreSQL similarity test",
)


def seed(engine) -> None:
    with Session(engine) as session:
        session.merge(
            SourceDataset(
                id="similarity-dataset",
                repository="core-poems",
                commit_sha="b" * 40,
                license="MIT",
                source_url="https://example.org/core.json",
                data_version="2026.11.22",
                status="fixed",
            )
        )
        poems = {
            "poem-shangju": ("山居秋暝", "王維", ["空山新雨後", "天氣晚來秋"]),
            "poem-autumn": ("秋江", "測試作者", ["秋色满江天欲暮"]),
        }
        for poem_id, (title, author, lines) in poems.items():
            session.merge(
                Poem(
                    id=poem_id,
                    source_dataset_id="similarity-dataset",
                    title=title,
                    author=author,
                    dynasty="唐",
                    source_url="https://example.org/core.json",
                    data_version="2026.11.22",
                )
            )
            for index, text in enumerate(lines):
                session.merge(
                    PoemLine(
                        id=f"{poem_id}:{index}",
                        poem_id=poem_id,
                        line_index=index,
                        line_text=text,
                        line_length=len(text),
                    )
                )
        session.commit()


def test_select_fragments_uses_character_shingles() -> None:
    fragments = select_fragments("空山新雨后")

    assert "空山" in fragments
    assert "新雨" in fragments
    assert fragments[-1] == "空山新雨后"


@pytest.mark.asyncio
async def test_similarity_matches_chinese_lines_without_trigram() -> None:
    engine = create_engine(os.environ["TEST_DATABASE_URL"], pool_pre_ping=True)
    seed(engine)

    response = await SimilarityService().check(
        SimilarityRequest(text="空山新雨后", limit=5)
    )

    assert response.matches, "a stored traditional line must match a simplified query"
    top = response.matches[0]
    assert top.level == "exact"
    assert top.score == 1.0
    assert top.source.lineText == "空山新雨後"
    assert top.source.title == "山居秋暝"
    assert top.source.author == "王維"


@pytest.mark.asyncio
async def test_similarity_reports_single_character_differences() -> None:
    engine = create_engine(os.environ["TEST_DATABASE_URL"], pool_pre_ping=True)
    seed(engine)

    response = await SimilarityService().check(
        SimilarityRequest(text="秋色满江天欲晚", limit=5)
    )

    match = next(
        item for item in response.matches if item.source.id == "poem-autumn:0"
    )
    assert match.level == "one_char"
    assert 0 < match.score < 1


@pytest.mark.asyncio
async def test_similarity_ignores_unrelated_lines() -> None:
    engine = create_engine(os.environ["TEST_DATABASE_URL"], pool_pre_ping=True)
    seed(engine)

    response = await SimilarityService().check(
        SimilarityRequest(text="孤帆远影碧空尽", limit=5)
    )

    assert all(item.source.id != "poem-autumn:0" for item in response.matches)
