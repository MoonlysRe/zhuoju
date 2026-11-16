import os

import pytest

from app.services.search import SearchService

pytestmark = pytest.mark.skipif(
    not os.getenv("TEST_DATABASE_URL"),
    reason="TEST_DATABASE_URL is required for PostgreSQL search integration",
)


@pytest.mark.asyncio
async def test_hybrid_search_runs_against_postgres() -> None:
    service = SearchService()
    response = await service.search_against_database(
        query="空山",
        mode="keyword",
        limit=5,
    )

    assert isinstance(response, list)
