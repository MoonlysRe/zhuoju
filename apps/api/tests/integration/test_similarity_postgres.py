import os

import pytest

from app.schemas.similarity import SimilarityRequest
from app.services.similarity_service import SimilarityService

pytestmark = pytest.mark.skipif(
    not os.getenv("TEST_DATABASE_URL"),
    reason="TEST_DATABASE_URL is required for pg_trgm similarity integration",
)


@pytest.mark.asyncio
async def test_pg_trgm_similarity_query() -> None:
    result = await SimilarityService().check(
        SimilarityRequest(text="秋色满江天欲暮", limit=5)
    )

    assert isinstance(result.matches, list)
