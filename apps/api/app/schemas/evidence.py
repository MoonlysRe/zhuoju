from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl

SearchProviderName = Literal["tavily", "serper", "searxng"]


class EvidenceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: SearchProviderName
    query: str = Field(min_length=1, max_length=200)
    baseUrl: HttpUrl | None = None
    limit: int = Field(default=8, ge=1, le=20)


class WebEvidence(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str
    excerpt: str
    url: str
    retrievedAt: str
    domain: str
    sourceTier: Literal["web"] = "web"


class EvidenceResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[WebEvidence]
