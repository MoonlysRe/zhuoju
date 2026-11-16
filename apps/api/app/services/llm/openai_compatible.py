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
            raise LlmRequestError("Model provider request failed.") from None

        if 300 <= response.status_code < 400:
            raise LlmRequestError("Model provider redirects are not allowed.")
        if response.status_code >= 400:
            raise LlmRequestError(
                f"Model provider rejected the request ({response.status_code})."
            )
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
