from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.creation_context import CreationContextSnapshot

FormId = Literal["wujue", "qijue", "wulv", "qilv"]
Route = Literal["safe", "novel", "contrarian"]
ConstraintState = Literal["valid", "near", "invalid"]


class LockRange(BaseModel):
    start: int
    end: int
    level: Literal["character", "word", "line", "couplet"]


class CandidateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    level: Literal["character", "word", "line", "couplet"]
    form: FormId
    lineIndex: int = Field(ge=0)
    currentText: str
    neighboringLines: list[str] = Field(default_factory=list)
    locks: list[LockRange] = Field(default_factory=list)
    mustInclude: list[str] = Field(default_factory=list)
    forbidden: list[str] = Field(default_factory=list)
    selectedEvidenceIds: list[str] = Field(default_factory=list)
    allowMaterialExpansion: bool = False
    avoidRoutes: list[Route] = Field(default_factory=list, max_length=3)
    creationContext: CreationContextSnapshot | None = None


class CandidateApiRequest(CandidateRequest):
    pass


class CandidateItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1)
    route: Route
    reason: str = Field(min_length=1, max_length=200)
    constraintState: ConstraintState
    evidenceIds: list[str] = Field(default_factory=list)
    isAiAssociation: bool


class CandidateResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    candidates: list[CandidateItem]

    @model_validator(mode="after")
    def exact_quotas_and_unique_texts(self) -> CandidateResponse:
        counts = {
            route: sum(candidate.route == route for candidate in self.candidates)
            for route in ("safe", "novel", "contrarian")
        }
        if len(self.candidates) != 8 or counts != {
            "safe": 4,
            "novel": 2,
            "contrarian": 2,
        }:
            raise ValueError("Candidates require exactly 4 safe, 2 novel, and 2 contrarian items.")
        texts = [candidate.text for candidate in self.candidates]
        if len(set(texts)) != len(texts):
            raise ValueError("Candidate texts must be unique.")
        return self
