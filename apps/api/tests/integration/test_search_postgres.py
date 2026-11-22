import os

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.db.models import Poem, PoemLine, SourceDataset
from app.services.search import SearchService

pytestmark = pytest.mark.skipif(
    not os.getenv("TEST_DATABASE_URL"),
    reason="TEST_DATABASE_URL is required for PostgreSQL search integration",
)


def seed(engine) -> None:
    with Session(engine) as session:
        session.merge(
            SourceDataset(
                id="test-dataset",
                repository="palemoky/chinese-poetry",
                commit_sha="a" * 40,
                license="MIT",
                source_url="https://example.org/tang.json",
                data_version="2026.11.22",
                status="fixed",
            )
        )
        session.merge(
            Poem(
                id="poem-shangju",
                source_dataset_id="test-dataset",
                title="山居秋暝",
                author="王維",
                dynasty="唐",
                source_url="https://example.org/tang.json",
                data_version="2026.11.22",
            )
        )
        session.merge(
            PoemLine(
                id="poem-shangju:0",
                poem_id="poem-shangju",
                line_index=0,
                line_text="空山新雨後",
                line_length=5,
            )
        )
        session.merge(
            Poem(
                id="poem-ascii",
                source_dataset_id="test-dataset",
                title="Autumn River",
                author="Test Poet",
                dynasty="唐",
                source_url="https://example.org/tang.json",
                data_version="2026.11.22",
            )
        )
        session.merge(
            PoemLine(
                id="poem-ascii:0",
                poem_id="poem-ascii",
                line_index=0,
                line_text="autumn river",
                line_length=7,
            )
        )
        session.commit()


@pytest.mark.asyncio
async def test_hybrid_search_returns_seeded_lines() -> None:
    engine = create_engine(os.environ["TEST_DATABASE_URL"], pool_pre_ping=True)
    seed(engine)

    response = await SearchService().search_against_database(
        query="空山",
        mode="keyword",
        limit=5,
    )

    assert response, "seeded line must be found"
    match = next(item for item in response if item.id == "poem-shangju:0")
    assert match.lineText == "空山新雨後"
    assert match.title == "山居秋暝"
    assert match.author == "王維"
    assert match.lineLength == 5
    assert match.sourceName == "palemoky/chinese-poetry"
    assert match.score >= 0
    assert match.fitReason


@pytest.mark.asyncio
async def test_keyword_search_ranks_ascii_candidates_by_trigram_score() -> None:
    engine = create_engine(os.environ["TEST_DATABASE_URL"], pool_pre_ping=True)
    seed(engine)

    response = await SearchService().search_against_database(
        query="autumn rive",
        mode="keyword",
        limit=5,
    )

    match = next(item for item in response if item.id == "poem-ascii:0")
    assert match.score > 0
    assert match.lineLength == 7


@pytest.mark.asyncio
async def test_search_finds_matches_by_title_and_author() -> None:
    engine = create_engine(os.environ["TEST_DATABASE_URL"], pool_pre_ping=True)
    seed(engine)

    service = SearchService()
    by_title = await service.search_against_database(
        query="山居秋暝", mode="keyword", limit=5
    )
    by_author = await service.search_against_database(
        query="王維", mode="keyword", limit=5
    )

    assert any(item.id == "poem-shangju:0" for item in by_title)
    assert any(item.id == "poem-shangju:0" for item in by_author)
