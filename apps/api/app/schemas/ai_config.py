from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, SecretStr


class AiConfigResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: Literal["deepseek"] = "deepseek"
    baseUrl: str
    model: str
    configured: bool
    searchMode: Literal["web_search"] = "web_search"
    webConfigurable: bool


class AiConfigUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    apiKey: SecretStr | None = None
    model: str = Field(min_length=1, max_length=100)
