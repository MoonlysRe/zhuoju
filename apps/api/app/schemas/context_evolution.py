from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.brief import (
    BriefData,
    BriefQuestionSuggestion,
    FormId,
    RouteSuggestion,
)

ContextUpdateTarget = Literal["directions", "questions", "skeleton"]
RhymeBookId = Literal["pingshui", "xinyun", "tongyun"]
QuestionStatus = Literal["pending", "answered", "skipped"]
DirectionStatus = Literal["suggested", "selected", "rejected"]
Origin = Literal["local", "ai", "user"]
InterpretationStatus = Literal[
    "saved",
    "pending",
    "applied",
    "failed",
    "cancelled",
]


class ContextQuestionSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=200)
    prompt: str = Field(min_length=1, max_length=300)
    options: list[str] = Field(min_length=2, max_length=4)
    whyItMatters: str = Field(min_length=1, max_length=400)
    answer: str | None = Field(default=None, max_length=300)
    status: QuestionStatus
    round: int | None = Field(default=None, ge=1)
    origin: Origin
    basisRevision: int = Field(ge=0)


class ContextDirectionSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=200)
    title: str = Field(min_length=1, max_length=200)
    structure: str = Field(min_length=1, max_length=600)
    materialDirections: list[str] = Field(default_factory=list, max_length=6)
    risk: str = Field(max_length=300)
    status: DirectionStatus
    origin: Origin
    basisRevision: int = Field(ge=0)


class ContextSkeletonSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: str = Field(min_length=1, max_length=40)
    purpose: str = Field(min_length=1, max_length=300)
    materialDirection: str | None = Field(default=None, max_length=200)


class InterpretationPromptSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=200)
    text: str = Field(min_length=1, max_length=6000)
    createdAt: str = Field(min_length=1, max_length=40)
    updateTargets: list[ContextUpdateTarget] = Field(default_factory=list, max_length=3)
    requestId: str | None = Field(default=None, max_length=200)
    status: InterpretationStatus
    appliedTargets: list[ContextUpdateTarget] = Field(
        default_factory=list,
        max_length=3,
    )
    error: str | None = Field(default=None, max_length=1000)


class ContextEvolutionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requestId: str = Field(min_length=1, max_length=200)
    projectId: str | None = Field(default=None, max_length=200)
    contextRevision: int = Field(ge=0)
    linesVersion: str = Field(min_length=1, max_length=20000)
    targets: list[ContextUpdateTarget] = Field(min_length=1, max_length=3)
    note: str | None = Field(default=None, max_length=4000)
    questionMode: Literal["deepen"] | None = None
    seed: str = Field(min_length=1, max_length=1000)
    brief: BriefData
    form: FormId | None = None
    rhymeBook: RhymeBookId | None = None
    lines: list[str] = Field(default_factory=list)
    questionPromptView: list[ContextQuestionSnapshot] = Field(
        default_factory=list,
        max_length=12,
    )
    omittedQuestionCount: int = Field(default=0, ge=0)
    directions: list[ContextDirectionSnapshot] = Field(
        default_factory=list,
        max_length=100,
    )
    selectedDirectionId: str | None = Field(default=None, max_length=200)
    skeleton: list[ContextSkeletonSnapshot] = Field(
        default_factory=list,
        max_length=16,
    )
    interpretationPromptView: list[InterpretationPromptSnapshot] = Field(
        default_factory=list,
        max_length=8,
    )
    omittedInterpretationCount: int = Field(default=0, ge=0)

    @model_validator(mode="after")
    def validate_targets(self) -> ContextEvolutionRequest:
        if len(set(self.targets)) != len(self.targets):
            raise ValueError("Context update targets must be unique.")
        if "questions" in self.targets:
            if self.questionMode != "deepen":
                raise ValueError("Question updates require questionMode=deepen.")
        elif self.questionMode is not None:
            raise ValueError("questionMode is only valid when questions are requested.")
        if "skeleton" in self.targets and not self.selectedDirectionId:
            raise ValueError("Skeleton updates require a selected direction.")
        return self


class ContextSkeletonSuggestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: str = Field(min_length=1, max_length=40)
    purpose: str = Field(min_length=1, max_length=300)
    materialDirection: str | None = Field(default=None, max_length=200)


class ContextEvolutionPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    directions: list[RouteSuggestion] | None = None
    questions: list[BriefQuestionSuggestion] | None = Field(
        default=None,
        max_length=3,
    )
    skeleton: list[ContextSkeletonSuggestion] | None = None

    @model_validator(mode="after")
    def validate_payload(self) -> ContextEvolutionPayload:
        if self.directions is not None:
            kinds = [route.kind for route in self.directions]
            if len(kinds) != 3 or set(kinds) != {"safe", "novel", "contrarian"}:
                raise ValueError(
                    "Directions require exactly one safe, novel, and contrarian route."
                )
        if self.questions is not None and not 1 <= len(self.questions) <= 3:
            raise ValueError("Deepening must return 1-3 questions.")
        if self.skeleton is not None and not self.skeleton:
            raise ValueError("Skeleton updates must return at least one slot.")
        return self


class ContextEvolutionResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requestId: str
    revision: int = Field(ge=0)
    appliedTargets: list[ContextUpdateTarget] = Field(min_length=1, max_length=3)
    directions: list[RouteSuggestion] | None = None
    questions: list[BriefQuestionSuggestion] | None = None
    skeleton: list[ContextSkeletonSuggestion] | None = None

    @model_validator(mode="after")
    def validate_applied_targets(self) -> ContextEvolutionResponse:
        if len(set(self.appliedTargets)) != len(self.appliedTargets):
            raise ValueError("Applied targets must be unique.")
        returned = {
            target
            for target in ("directions", "questions", "skeleton")
            if getattr(self, target) is not None
        }
        if returned != set(self.appliedTargets):
            raise ValueError("Applied targets must match returned result fields.")
        return self
