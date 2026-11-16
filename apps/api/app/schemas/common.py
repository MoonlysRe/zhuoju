from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict


class ApiSuccess[T](BaseModel):
    model_config = ConfigDict(extra="forbid")

    schemaVersion: Literal[1] = 1
    data: T


class ApiErrorDetail(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str
    message: str
    requestId: str
    details: object | None = None


class ApiError(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schemaVersion: Literal[1] = 1
    error: ApiErrorDetail
