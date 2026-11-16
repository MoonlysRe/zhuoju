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
    providerName: Literal["openai", "deepseek", "qwen", "kimi", "custom"] = "custom"
    baseUrl: str
    model: str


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
    routes: list[RouteSuggestion]
    evidenceIds: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def exactly_three_kinds(self) -> BriefResponse:
        kinds = [route.kind for route in self.routes]
        if len(kinds) != 3 or set(kinds) != {"safe", "novel", "contrarian"}:
            raise ValueError("Routes must contain exactly one safe, novel, and contrarian route.")
        return self
