"""Create public retrieval schema.

Revision ID: 0001_initial
Revises:
Create Date: 2026-11-17
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import Vector
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    op.create_table(
        "source_datasets",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("repository", sa.String(length=255), nullable=False),
        sa.Column("commit_sha", sa.String(length=40), nullable=False),
        sa.Column("license", sa.String(length=64), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("data_version", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name="pk_source_datasets"),
    )
    op.create_table(
        "poems",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("source_dataset_id", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=512), nullable=False),
        sa.Column("author", sa.String(length=255), nullable=False),
        sa.Column("dynasty", sa.String(length=64), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("data_version", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["source_dataset_id"],
            ["source_datasets.id"],
            name="fk_poems_source_dataset_id_source_datasets",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_poems"),
    )
    op.create_table(
        "poem_lines",
        sa.Column("id", sa.String(length=96), nullable=False),
        sa.Column("poem_id", sa.String(length=64), nullable=False),
        sa.Column("line_index", sa.Integer(), nullable=False),
        sa.Column("line_text", sa.Text(), nullable=False),
        sa.Column("line_length", sa.Integer(), nullable=False),
        sa.Column("embedding", Vector(dim=512), nullable=True),
        sa.CheckConstraint(
            "line_index >= 0",
            name="ck_poem_lines_line_index_nonnegative",
        ),
        sa.CheckConstraint(
            "line_length IN (5, 7)",
            name="ck_poem_lines_line_length_allowed",
        ),
        sa.ForeignKeyConstraint(
            ["poem_id"],
            ["poems.id"],
            name="fk_poem_lines_poem_id_poems",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_poem_lines"),
    )
    op.create_table(
        "evidence_items",
        sa.Column("id", sa.String(length=96), nullable=False),
        sa.Column("source_dataset_id", sa.String(length=64), nullable=False),
        sa.Column("source_name", sa.String(length=255), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=True),
        sa.Column("source_tier", sa.String(length=32), nullable=False),
        sa.Column("original_text", sa.Text(), nullable=False),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("source_hash", sa.String(length=64), nullable=True),
        sa.CheckConstraint(
            "source_tier IN ('primary', 'secondary', 'web', 'ai_association')",
            name="ck_evidence_items_source_tier_allowed",
        ),
        sa.ForeignKeyConstraint(
            ["source_dataset_id"],
            ["source_datasets.id"],
            name="fk_evidence_items_source_dataset_id_source_datasets",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_evidence_items"),
    )
    op.create_table(
        "search_cache",
        sa.Column("id", sa.String(length=96), nullable=False),
        sa.Column("query_hash", sa.String(length=64), nullable=False),
        sa.Column("mode", sa.String(length=16), nullable=False),
        sa.Column("filters", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("result_ids", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_search_cache"),
    )
    op.create_index(
        "ix_search_cache_query_hash",
        "search_cache",
        ["query_hash"],
        unique=False,
    )
    op.create_table(
        "analytics_events",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("event_name", sa.String(length=64), nullable=False),
        sa.Column("session_hash", sa.String(length=64), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("route", sa.String(length=255), nullable=False),
        sa.Column("error_code", sa.String(length=64), nullable=True),
        sa.CheckConstraint(
            "event_name IN ("
            "'project_created','candidate_adopted','lock_created','meter_checked',"
            "'critique_requested','exported','project_abandoned','app_error'"
            ")",
            name="ck_analytics_events_event_name_allowed",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_analytics_events"),
    )
    op.create_index(
        "ix_poems_title_trgm",
        "poems",
        ["title"],
        unique=False,
        postgresql_using="gin",
        postgresql_ops={"title": "gin_trgm_ops"},
    )
    op.create_index(
        "ix_poems_author_trgm",
        "poems",
        ["author"],
        unique=False,
        postgresql_using="gin",
        postgresql_ops={"author": "gin_trgm_ops"},
    )
    op.create_index(
        "ix_poem_lines_text_trgm",
        "poem_lines",
        ["line_text"],
        unique=False,
        postgresql_using="gin",
        postgresql_ops={"line_text": "gin_trgm_ops"},
    )
    op.create_index(
        "ix_poem_lines_embedding_hnsw",
        "poem_lines",
        ["embedding"],
        unique=False,
        postgresql_using="hnsw",
        postgresql_ops={"embedding": "vector_cosine_ops"},
    )


def downgrade() -> None:
    op.drop_index("ix_poem_lines_embedding_hnsw", table_name="poem_lines")
    op.drop_index("ix_poem_lines_text_trgm", table_name="poem_lines")
    op.drop_index("ix_poems_author_trgm", table_name="poems")
    op.drop_index("ix_poems_title_trgm", table_name="poems")
    op.drop_table("analytics_events")
    op.drop_index("ix_search_cache_query_hash", table_name="search_cache")
    op.drop_table("search_cache")
    op.drop_table("evidence_items")
    op.drop_table("poem_lines")
    op.drop_table("poems")
    op.drop_table("source_datasets")
