from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class EvidenceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    query: str = Field(min_length=1, max_length=128)
    limit: int = Field(default=8, ge=1, le=20)


class WebEvidence(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str
    excerpt: str
    url: str
    retrievedAt: str
    domain: str
    sourceTier: Literal["web"] = "web"
    siteName: str | None = None
    publishedAt: str | None = None
    authority: int = Field(default=-1, ge=-1, le=4)
    relevanceScore: float = 0


class EvidenceResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: Literal["deepseek"] = "deepseek"
    mode: Literal["web_search"] = "web_search"
    items: list[WebEvidence]
