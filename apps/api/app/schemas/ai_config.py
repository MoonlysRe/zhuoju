from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict


class AiConfigResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: Literal["deepseek"] = "deepseek"
    baseUrl: str
    model: str
    configured: bool
    searchMode: Literal["web_search"] = "web_search"
