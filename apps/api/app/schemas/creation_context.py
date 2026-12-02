from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.context_evolution import InterpretationPromptSnapshot

CreationStage = Literal["seed", "intent", "skeleton", "partial", "full"]
FormId = Literal["wujue", "qijue", "wulv", "qilv"]
RhymeBookId = Literal["pingshui", "xinyun", "tongyun"]
ReferenceKind = Literal[
    "corpus_line",
    "verified_allusion",
    "allusion_candidate",
    "web_evidence",
    "ai_association",
]
ReferenceTier = Literal["primary", "secondary", "web", "ai_association"]
LockLevel = Literal["character", "word", "line", "couplet"]


class BriefSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rawInputs: list[str] = Field(default_factory=list, max_length=20)
    theme: str | None = Field(default=None, max_length=300)
    scene: str | None = Field(default=None, max_length=300)
    emotion: str | None = Field(default=None, max_length=300)
    audience: str | None = Field(default=None, max_length=300)
    season: str | None = Field(default=None, max_length=300)
    mustInclude: list[str] = Field(default_factory=list, max_length=20)
    forbidden: list[str] = Field(default_factory=list, max_length=20)
    notes: str = Field(default="", max_length=1000)


class LockedRangeSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lineIndex: int = Field(ge=0)
    start: int = Field(ge=0)
    end: int = Field(ge=0)
    level: LockLevel


class SelectedSourceSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=200)
    originalText: str = Field(min_length=1, max_length=300)
    sourceName: str = Field(min_length=1, max_length=200)
    sourceUrl: str | None = Field(default=None, max_length=2000)
    sourceTier: ReferenceTier
    retrievedAt: str | None = Field(default=None, max_length=40)
    isAiSummary: bool
    variants: list[str] | None = Field(default=None, max_length=6)
    explanation: str | None = Field(default=None, max_length=600)


class AnsweredQuestionSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: str = Field(min_length=1, max_length=300)
    answer: str = Field(min_length=1, max_length=300)


class SelectedDirectionSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=200)
    structure: str = Field(min_length=1, max_length=600)
    materialDirections: list[str] = Field(default_factory=list, max_length=6)
    risk: str = Field(max_length=300)


class SkeletonSlotSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: str = Field(min_length=1, max_length=40)
    purpose: str = Field(min_length=1, max_length=300)
    materialDirection: str | None = Field(default=None, max_length=200)


class FixedReferenceSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: ReferenceKind
    text: str = Field(min_length=1, max_length=300)
    sourceName: str = Field(min_length=1, max_length=200)
    sourceUrl: str | None = Field(default=None, max_length=2000)
    sourceTier: ReferenceTier


class CreationContextSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schemaVersion: Literal[1]
    revision: int = Field(ge=0)
    stage: CreationStage
    seed: str = Field(min_length=1, max_length=1000)
    brief: BriefSnapshot | None = None
    form: FormId | None = None
    rhymeBook: RhymeBookId | None = None
    lockedRanges: list[LockedRangeSnapshot] = Field(
        default_factory=list,
        max_length=64,
    )
    selectedSources: list[SelectedSourceSnapshot] = Field(
        default_factory=list,
        max_length=5,
    )
    answeredQuestions: list[AnsweredQuestionSnapshot] = Field(
        default_factory=list,
        max_length=5,
    )
    selectedDirection: SelectedDirectionSnapshot | None = None
    skeleton: list[SkeletonSlotSnapshot] = Field(default_factory=list, max_length=8)
    pinnedReferences: list[FixedReferenceSnapshot] = Field(
        default_factory=list,
        max_length=5,
    )
    interpretations: list[InterpretationPromptSnapshot] = Field(
        default_factory=list,
        max_length=8,
    )
    omittedInterpretationCount: int = Field(default=0, ge=0)
