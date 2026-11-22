import os

import pytest
from sqlalchemy import create_engine, text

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


@pytest.mark.xfail(
    strict=True,
    reason=(
        "CJK trigrams require an ICU/locale-aware PostgreSQL build; the "
        "portable C-locale build returns none. Remove this marker once an "
        "ICU instance proves the behaviour."
    ),
)
@pytest.mark.asyncio
async def test_cjk_trigrams_are_available() -> None:
    engine = create_engine(os.environ["TEST_DATABASE_URL"], pool_pre_ping=True)
    with engine.connect() as connection:
        trigrams = connection.execute(
            text("SELECT show_trgm(:value)"), {"value": "空山新雨后"}
        ).scalar()
        similarity = connection.execute(
            text("SELECT similarity(:left, :right)"),
            {"left": "空山新雨后", "right": "空山新雨後"},
        ).scalar()

    assert trigrams, "pg_trgm produced no CJK trigrams"
    assert float(similarity) > 0.3
