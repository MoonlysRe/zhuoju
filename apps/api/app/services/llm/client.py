from __future__ import annotations

from typing import TypeVar

from pydantic import BaseModel

from app.services.llm.base import LlmConfig
from app.services.llm.openai_compatible import OpenAICompatibleClient

OutputModel = TypeVar("OutputModel", bound=BaseModel)

PROVIDER_PRESETS = {
    "openai": "https://api.openai.com/v1",
    "deepseek": "https://api.deepseek.com",
    "qwen": "https://dashscope.aliyuncs.com/compatible-mode/v1",
    "kimi": "https://api.moonshot.cn/v1",
}


class LlmClient:
    def __init__(self, client: OpenAICompatibleClient | None = None) -> None:
        self.client = client or OpenAICompatibleClient()

    async def complete_json(
        self,
        config: LlmConfig,
        *,
        messages: list[dict[str, str]],
        schema: type[OutputModel],
        timeout: float = 90.0,
    ) -> dict[str, object]:
        return await self.client.complete_json(
            config,
            messages=messages,
            schema=schema,
            timeout=timeout,
        )
