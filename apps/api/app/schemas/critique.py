from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class CritiqueRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lines: list[str] = Field(min_length=1)
    selectedEvidenceIds: list[str] = Field(default_factory=list)


class CritiqueApiRequest(CritiqueRequest):
    providerName: str = "custom"
    baseUrl: str
    model: str


class CritiqueResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    meaning: str
    structure: str
    imagery: str
    language: str
    allusion: str
    form: str
