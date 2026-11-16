from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

SimilarityLevel = Literal["exact", "one_char", "high", "thematic"]


class SimilarityRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=200)
    limit: int = Field(default=8, ge=1, le=20)


class SimilaritySource(BaseModel):
    id: str
    lineText: str
    title: str
    author: str
    dynasty: str
    sourceName: str
    sourceUrl: str | None = None


class SimilarityMatch(BaseModel):
    level: SimilarityLevel
    score: float = Field(ge=0, le=1)
    source: SimilaritySource


class SimilarityResponse(BaseModel):
    matches: list[SimilarityMatch]
