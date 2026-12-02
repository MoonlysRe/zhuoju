from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

FormId = Literal["wujue", "qijue", "wulv", "qilv"]
RouteKind = Literal["safe", "novel", "contrarian"]


class BriefRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    input: str = Field(min_length=1, max_length=4000)
    suggestedForm: FormId | None = None


class BriefApiRequest(BriefRequest):
    pass


class BriefData(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rawInputs: list[str]
    theme: str | None = None
    scene: str | None = None
    emotion: str | None = None
    audience: str | None = None
    season: str | None = None
    mustInclude: list[str] = Field(default_factory=list)
    forbidden: list[str] = Field(default_factory=list)
    notes: str = ""


class BriefQuestionSuggestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: str = Field(min_length=1, max_length=300)
    options: list[str] = Field(min_length=2, max_length=4)
    whyItMatters: str = Field(min_length=1, max_length=400)

    @model_validator(mode="after")
    def unique_options(self) -> BriefQuestionSuggestion:
        if len(set(self.options)) != len(self.options):
            raise ValueError("Brief question options must be unique.")
        return self


class RouteSuggestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: RouteKind
    title: str
    structure: str
    materialDirections: list[str]
    risk: str


class BriefResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    brief: BriefData
    suggestedForm: FormId | None
    formReason: str
    questions: list[BriefQuestionSuggestion] = Field(
        default_factory=list,
        min_length=2,
        max_length=5,
    )
    routes: list[RouteSuggestion]
    evidenceIds: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def exactly_three_kinds(self) -> BriefResponse:
        kinds = [route.kind for route in self.routes]
        if len(kinds) != 3 or set(kinds) != {"safe", "novel", "contrarian"}:
            raise ValueError("Routes must contain exactly one safe, novel, and contrarian route.")
        return self
