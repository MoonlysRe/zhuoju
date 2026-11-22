from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.creation_context import CreationContextSnapshot


class CritiqueRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lines: list[str] = Field(min_length=1)
    selectedEvidenceIds: list[str] = Field(default_factory=list)
    creationContext: CreationContextSnapshot | None = None


class CritiqueApiRequest(CritiqueRequest):
    pass


class CritiqueResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    meaning: str
    structure: str
    imagery: str
    language: str
    allusion: str
    form: str
