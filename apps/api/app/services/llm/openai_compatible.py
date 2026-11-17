from __future__ import annotations

import json
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.security.provider_guard import ProviderUrlError, validate_provider_base_url
from app.security.url_guard import Resolver
from app.services.llm.base import (
    LlmConfig,
    LlmMessage,
    LlmRequestError,
    ModelOutputInvalid,
)

OutputModel = TypeVar("OutputModel", bound=BaseModel)
MAX_RESPONSE_BYTES = 2 * 1024 * 1024


def provider_error_message(status_code: int) -> str:
    if status_code == 400:
        return (
            "模型供应商拒绝了请求（400）。请检查模型名称是否为 "
            "deepseek-flash 或 deepseek-v4-pro，并确认账户已开通该模型。"
        )
    if status_code in {401, 403}:
        return (
            f"模型供应商鉴权失败（{status_code}）。"
            "请检查 API Key 是否正确且具备模型权限。"
        )
    if status_code == 404:
        return (
            "模型接口不存在（404）。请检查 Base URL；DeepSeek 可使用 "
            "https://api.deepseek.com 或 https://api.deepseek.com/v1。"
        )
    if status_code == 429:
        return "模型供应商限流或额度不足（429）。请稍后重试并检查账户额度。"
    if status_code >= 500:
        return f"模型供应商暂时不可用（{status_code}）。请稍后重试。"
    return f"模型供应商拒绝了请求（{status_code}）。"


class OpenAICompatibleClient:
    def __init__(
        self,
        *,
        resolver: Resolver | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.resolver = resolver
        self.transport = transport

    async def complete_json(
        self,
        config: LlmConfig,
        *,
        messages: list[dict[str, str]],
        schema: type[OutputModel],
        timeout: float = 90.0,
    ) -> dict[str, object]:
        validated_messages = [LlmMessage.model_validate(message) for message in messages]
        try:
            validate_provider_base_url(config.baseUrl, resolver=self.resolver)
        except ProviderUrlError as error:
            raise LlmRequestError("Provider URL is not allowed.") from error

        timeout_config = httpx.Timeout(
            connect=min(10.0, timeout),
            read=timeout,
            write=timeout,
            pool=min(10.0, timeout),
        )
        request_body = {
            "model": config.model,
            "messages": [message.model_dump() for message in validated_messages],
            "response_format": {"type": "json_object"},
            "stream": False,
        }
        headers = {"Authorization": f"Bearer {config.apiKey.get_secret_value()}"}

        try:
            async with httpx.AsyncClient(
                timeout=timeout_config,
                follow_redirects=False,
                transport=self.transport,
            ) as client:
                response = await client.post(
                    f"{config.baseUrl.rstrip('/')}/chat/completions",
                    headers=headers,
                    json=request_body,
                )
        except httpx.HTTPError:
            raise LlmRequestError(
                "无法连接模型供应商。请检查 Base URL、网络和代理设置。"
            ) from None

        if 300 <= response.status_code < 400:
            raise LlmRequestError("模型供应商返回了不允许的重定向。")
        if response.status_code >= 400:
            raise LlmRequestError(provider_error_message(response.status_code))
        if len(response.content) > MAX_RESPONSE_BYTES:
            raise LlmRequestError("Model response exceeded 2MB.")

        try:
            payload = response.json()
            content = payload["choices"][0]["message"]["content"]
            parsed = json.loads(content) if isinstance(content, str) else content
            validated = schema.model_validate(parsed)
        except (KeyError, IndexError, TypeError, ValueError, ValidationError) as error:
            raise ModelOutputInvalid("Model output did not match the required JSON schema.") from error
        return validated.model_dump()
