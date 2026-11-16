from __future__ import annotations

from datetime import datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

metadata = Base.metadata


class SourceDataset(Base):
    __tablename__ = "source_datasets"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    repository: Mapped[str] = mapped_column(String(255), nullable=False)
    commit_sha: Mapped[str] = mapped_column(String(40), nullable=False)
    license: Mapped[str] = mapped_column(String(64), nullable=False)
    source_url: Mapped[str] = mapped_column(Text, nullable=False)
    data_version: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    poems: Mapped[list[Poem]] = relationship(back_populates="source_dataset")


class Poem(Base):
    __tablename__ = "poems"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    source_dataset_id: Mapped[str] = mapped_column(
        ForeignKey("source_datasets.id", ondelete="RESTRICT"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(512), nullable=False)
    author: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    dynasty: Mapped[str] = mapped_column(String(64), nullable=False)
    source_url: Mapped[str] = mapped_column(Text, nullable=False)
    data_version: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    source_dataset: Mapped[SourceDataset] = relationship(back_populates="poems")
    lines: Mapped[list[PoemLine]] = relationship(
        back_populates="poem", cascade="all, delete-orphan"
    )


class PoemLine(Base):
    __tablename__ = "poem_lines"
    __table_args__ = (
        CheckConstraint("line_length IN (5, 7)", name="line_length_allowed"),
        CheckConstraint("line_index >= 0", name="line_index_nonnegative"),
    )

    id: Mapped[str] = mapped_column(String(96), primary_key=True)
    poem_id: Mapped[str] = mapped_column(
        ForeignKey("poems.id", ondelete="CASCADE"), nullable=False
    )
    line_index: Mapped[int] = mapped_column(Integer, nullable=False)
    line_text: Mapped[str] = mapped_column(Text, nullable=False)
    line_length: Mapped[int] = mapped_column(Integer, nullable=False)
    embedding: Mapped[list[float] | None] = mapped_column(Vector(512), nullable=True)

    poem: Mapped[Poem] = relationship(back_populates="lines")


class EvidenceItem(Base):
    __tablename__ = "evidence_items"
    __table_args__ = (
        CheckConstraint(
            "source_tier IN ('primary', 'secondary', 'web', 'ai_association')",
            name="source_tier_allowed",
        ),
    )

    id: Mapped[str] = mapped_column(String(96), primary_key=True)
    source_dataset_id: Mapped[str] = mapped_column(
        ForeignKey("source_datasets.id", ondelete="RESTRICT"), nullable=False
    )
    source_name: Mapped[str] = mapped_column(String(255), nullable=False)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_tier: Mapped[str] = mapped_column(String(32), nullable=False)
    original_text: Mapped[str] = mapped_column(Text, nullable=False)
    verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    source_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)


class SearchCache(Base):
    __tablename__ = "search_cache"

    id: Mapped[str] = mapped_column(String(96), primary_key=True)
    query_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    mode: Mapped[str] = mapped_column(String(16), nullable=False)
    filters: Mapped[dict[str, object]] = mapped_column(
        JSONB, nullable=False, default=dict
    )
    result_ids: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )


class AnalyticsEvent(Base):
    __tablename__ = "analytics_events"
    __table_args__ = (
        CheckConstraint(
            "event_name IN ("
            "'project_created','candidate_adopted','lock_created','meter_checked',"
            "'critique_requested','exported','project_abandoned','app_error'"
            ")",
            name="event_name_allowed",
        ),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    event_name: Mapped[str] = mapped_column(String(64), nullable=False)
    session_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    route: Mapped[str] = mapped_column(String(255), nullable=False)
    error_code: Mapped[str | None] = mapped_column(String(64), nullable=True)


Index(
    "ix_poems_title_trgm",
    Poem.title,
    postgresql_using="gin",
    postgresql_ops={"title": "gin_trgm_ops"},
)
Index(
    "ix_poems_author_trgm",
    Poem.author,
    postgresql_using="gin",
    postgresql_ops={"author": "gin_trgm_ops"},
)
Index(
    "ix_poem_lines_text_trgm",
    PoemLine.line_text,
    postgresql_using="gin",
    postgresql_ops={"line_text": "gin_trgm_ops"},
)
Index(
    "ix_poem_lines_embedding_hnsw",
    PoemLine.embedding,
    postgresql_using="hnsw",
    postgresql_ops={"embedding": "vector_cosine_ops"},
)
