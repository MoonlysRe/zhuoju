from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.creation_context import CreationContextSnapshot

DraftKind = Literal["safe", "novel", "contrarian"]


class DraftLock(BaseModel):
    lineIndex: int = Field(ge=0)
    start: int = Field(ge=0)
    end: int = Field(ge=0)


class DraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    form: Literal["wujue", "qijue", "wulv", "qilv"]
    currentLines: list[str]
    mustInclude: list[str] = Field(default_factory=list)
    forbidden: list[str] = Field(default_factory=list)
    selectedEvidenceIds: list[str] = Field(default_factory=list)
    allowMaterialExpansion: bool = False
    locks: list[DraftLock] = Field(default_factory=list)
    creationContext: CreationContextSnapshot | None = None


class DraftApiRequest(DraftRequest):
    pass


class DraftVariant(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: DraftKind
    lines: list[str]
    rationale: str


class DraftResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    variants: list[DraftVariant]

    @model_validator(mode="after")
    def exactly_three_unique_kinds(self) -> DraftResponse:
        if len(self.variants) != 3:
            raise ValueError("Exactly three draft variants are required.")
        if {variant.kind for variant in self.variants} != {
            "safe",
            "novel",
            "contrarian",
        }:
            raise ValueError("Draft variants must use unique safe/novel/contrarian kinds.")
        return self
