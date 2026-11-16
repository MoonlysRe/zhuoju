from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, SecretStr


class LlmConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    providerName: Literal["openai", "deepseek", "qwen", "kimi", "custom"]
    baseUrl: str
    model: str = Field(min_length=1, max_length=200)
    apiKey: SecretStr


class LlmMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["system", "user", "assistant"]
    content: str


class LlmClientError(RuntimeError):
    pass


class LlmRequestError(LlmClientError):
    pass


class ModelOutputInvalid(LlmClientError):
    pass
