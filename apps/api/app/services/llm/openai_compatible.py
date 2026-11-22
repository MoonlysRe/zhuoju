from __future__ import annotations

import json
import re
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
JSON_FENCE = re.compile(r"^```(?:json)?\s*(.*?)\s*```$", re.DOTALL)
INITIAL_MAX_TOKENS = 4096
RETRY_MAX_TOKENS = 8192
RETRY_DIRECTIVE = (
    "上一次响应没有返回最终 JSON。不要输出推理、解释或 Markdown；"
    "只输出最终 JSON 对象，并严格遵守此前的 json_schema。"
)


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


def parse_json_content(
    content: object,
    *,
    finish_reason: object = None,
    has_reasoning_content: bool = False,
) -> object:
    if isinstance(content, dict):
        return content
    if isinstance(content, list):
        text_parts = [
            part["text"]
            for part in content
            if isinstance(part, dict)
            and part.get("type") == "text"
            and isinstance(part.get("text"), str)
        ]
        if text_parts:
            content = "".join(text_parts)
    if not isinstance(content, str) or not content.strip():
        if finish_reason == "length" and has_reasoning_content:
            raise ModelOutputInvalid(
                "模型把输出额度用于推理，未生成最终 JSON；系统已自动重试。"
            )
        if finish_reason == "length":
            raise ModelOutputInvalid(
                "模型输出达到了长度上限，未生成最终 JSON；系统已自动重试。"
            )
        if has_reasoning_content:
            raise ModelOutputInvalid(
                "模型只返回了推理内容，未返回最终 JSON；系统已自动重试。"
            )
        if isinstance(content, str):
            raise ModelOutputInvalid(
                "模型未生成可识别的 JSON，服务端已将无效输出替换为空白；"
                "系统已自动重试。"
            )
        raise ModelOutputInvalid("模型返回了空 JSON，请重试。")
    text = content.strip()
    fenced = JSON_FENCE.fullmatch(text)
    if fenced:
        text = fenced.group(1).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start >= 0 and end > start:
            try:
                return json.loads(text[start : end + 1])
            except json.JSONDecodeError:
                pass
    raise ModelOutputInvalid("模型输出不是可解析的 JSON，请重试。")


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
        try:
            return await self._complete_json_once(
                config,
                messages=messages,
                schema=schema,
                timeout=timeout,
                max_tokens=INITIAL_MAX_TOKENS,
            )
        except ModelOutputInvalid:
            return await self._complete_json_once(
                config,
                messages=[
                    *messages,
                    {"role": "user", "content": RETRY_DIRECTIVE},
                ],
                schema=schema,
                timeout=timeout,
                max_tokens=RETRY_MAX_TOKENS,
            )

    async def _complete_json_once(
        self,
        config: LlmConfig,
        *,
        messages: list[dict[str, str]],
        schema: type[OutputModel],
        timeout: float = 90.0,
        max_tokens: int,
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
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "只输出一个 JSON 对象，不要输出 Markdown、解释或额外文字。"
                        "输出必须符合以下 json_schema：\n"
                        + json.dumps(schema.model_json_schema(), ensure_ascii=False)
                    ),
                },
                *[message.model_dump() for message in validated_messages],
            ],
            "response_format": {"type": "json_object"},
            "max_tokens": max_tokens,
            "stream": False,
        }
        if config.providerName == "deepseek":
            request_body["thinking"] = {"type": "disabled"}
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
            choice = payload["choices"][0]
            message = choice["message"]
            content = message["content"]
            reasoning_content = message.get("reasoning_content")
            parsed = parse_json_content(
                content,
                finish_reason=choice.get("finish_reason"),
                has_reasoning_content=bool(reasoning_content),
            )
            validated = schema.model_validate(parsed)
        except ModelOutputInvalid:
            raise
        except (KeyError, IndexError, TypeError, ValueError, ValidationError) as error:
            raise ModelOutputInvalid("模型输出不符合要求的 JSON Schema。") from error
        return validated.model_dump()
