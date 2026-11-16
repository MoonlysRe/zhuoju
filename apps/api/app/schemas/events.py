from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

EventName = Literal[
    "project_created",
    "candidate_adopted",
    "lock_created",
    "meter_checked",
    "critique_requested",
    "exported",
    "project_abandoned",
    "app_error",
]


class AnalyticsEventIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    eventName: EventName
    sessionHash: str = Field(min_length=8, max_length=64)
    timestamp: datetime
    route: str = Field(min_length=1, max_length=255)
    errorCode: str | None = Field(default=None, max_length=64)
