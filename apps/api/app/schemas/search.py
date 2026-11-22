from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

SourceTier = Literal["primary", "secondary", "web", "ai_association"]
SearchMode = Literal["keyword", "semantic", "hybrid"]


class SearchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    query: str = Field(min_length=1, max_length=200)
    mode: SearchMode = "hybrid"
    limit: int = Field(default=20, ge=1, le=50)
    dynasty: str | None = None
    author: str | None = None
    line_length: Literal[5, 7] | None = None
    source_tiers: list[SourceTier] = Field(default_factory=list)


class SearchResultItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    lineText: str
    title: str
    author: str
    dynasty: str
    sourceName: str
    sourceTier: SourceTier
    sourceUrl: str | None = None
    lineLength: Literal[5, 7] | None = None
    score: float
    fitReason: str


class SearchResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[SearchResultItem]
    degraded: bool = False
    mode: SearchMode
