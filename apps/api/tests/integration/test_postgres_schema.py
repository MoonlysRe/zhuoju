import os

import pytest
from sqlalchemy import create_engine, inspect, text

from app.db.models import metadata

pytestmark = pytest.mark.skipif(
    not os.getenv("TEST_DATABASE_URL"),
    reason="TEST_DATABASE_URL is required for PostgreSQL integration tests",
)


def test_postgres_schema_can_be_created_and_inspected() -> None:
    engine = create_engine(os.environ["TEST_DATABASE_URL"], pool_pre_ping=True)
    with engine.begin() as connection:
        connection.execute(text("CREATE EXTENSION IF NOT EXISTS pg_trgm"))
        connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    metadata.create_all(engine, checkfirst=False)
    names = set(inspect(engine).get_table_names())

    assert {
        "source_datasets",
        "poems",
        "poem_lines",
        "evidence_items",
        "search_cache",
        "analytics_events",
    } <= names
