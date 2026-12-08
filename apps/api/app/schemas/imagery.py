from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.similarity import SimilaritySource

ImageryAiLevel = Literal["same_imagery", "related", "unrelated"]
ImageryAiStatus = Literal["disabled", "unconfigured", "applied", "failed"]


class ImageryTermOut(BaseModel):
    model_config = ConfigDict(extra="forbid")

    term: str
    category: str


class ImageryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=200)
    limit: int = Field(default=6, ge=1, le=12)
    useAi: bool = False


class ImageryAiVerdict(BaseModel):
    model_config = ConfigDict(extra="forbid")

    level: ImageryAiLevel
    reason: str


class ImageryAiSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: ImageryAiStatus


class ImageryMatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    score: float = Field(ge=0, le=1)
    sharedTerms: list[str]
    sharedCategories: list[str]
    moods: list[str]
    source: SimilaritySource
    ai: ImageryAiVerdict | None = None


class ImageryResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    queryTerms: list[ImageryTermOut]
    queryMoods: list[str]
    matches: list[ImageryMatch]
    ai: ImageryAiSummary


class ImageryJudgement(BaseModel):
    """One model verdict for one candidate; the id must be one we sent."""

    model_config = ConfigDict(extra="forbid")

    id: str
    level: ImageryAiLevel
    reason: str = Field(min_length=1, max_length=80)
    moods: list[str] = Field(default_factory=list)


class ImageryJudgements(BaseModel):
    """Schema the model must return for the optional AI re-ranking step."""

    model_config = ConfigDict(extra="forbid")

    judgements: list[ImageryJudgement] = Field(default_factory=list)
