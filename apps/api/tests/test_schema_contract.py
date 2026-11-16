from app.db.models import metadata

REQUIRED_TABLES = {
    "source_datasets",
    "poems",
    "poem_lines",
    "evidence_items",
    "search_cache",
    "analytics_events",
}

FORBIDDEN_TABLES = {
    "users",
    "projects",
    "drafts",
    "api_keys",
    "prompts",
}


def test_metadata_has_required_public_tables_and_no_user_content_tables() -> None:
    names = set(metadata.tables)

    assert REQUIRED_TABLES <= names
    assert names.isdisjoint(FORBIDDEN_TABLES)


def test_poem_line_embedding_is_512_dimensions() -> None:
    embedding = metadata.tables["poem_lines"].c.embedding

    assert getattr(embedding.type, "dim", None) == 512


def test_analytics_event_schema_is_exactly_whitelisted() -> None:
    columns = set(metadata.tables["analytics_events"].c.keys())

    assert columns == {
        "id",
        "event_name",
        "session_hash",
        "occurred_at",
        "route",
        "error_code",
    }


def test_search_cache_stores_query_hash_not_query_text() -> None:
    columns = set(metadata.tables["search_cache"].c.keys())

    assert "query_hash" in columns
    assert "query" not in columns
    assert "text" not in columns
