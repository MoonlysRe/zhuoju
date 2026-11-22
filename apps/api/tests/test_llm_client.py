import json
import logging
import socket

import httpx
import pytest
from pydantic import BaseModel

from app.services.llm.base import (
    LlmConfig,
    LlmRequestError,
    ModelOutputInvalid,
)
from app.services.llm.openai_compatible import OpenAICompatibleClient


class CandidateOutput(BaseModel):
    text: str


def resolver_for_public(host: str, port: int, *, type: int):
    return [(socket.AF_INET, type, 6, "", ("93.184.216.34", port))]


def config() -> LlmConfig:
    return LlmConfig(
        providerName="custom",
        baseUrl="https://provider.example/v1",
        model="fake-model",
        apiKey="secret-one-time-key",
    )


@pytest.mark.asyncio
async def test_complete_json_validates_model_output() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        payload = {
            "choices": [
                {
                    "message": {
                        "content": json.dumps({"text": "秋色满江天欲暮"})
                    }
                }
            ]
        }
        return httpx.Response(200, json=payload, request=request)

    client = OpenAICompatibleClient(
        resolver=resolver_for_public,
        transport=httpx.MockTransport(handler),
    )
    output = await client.complete_json(
        config(),
        messages=[{"role": "user", "content": "test"}],
        schema=CandidateOutput,
    )

    assert output == {"text": "秋色满江天欲暮"}


@pytest.mark.asyncio
async def test_json_request_includes_schema_guidance_and_token_limit() -> None:
    captured: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["body"] = json.loads(request.content)
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": '{"text":"ok"}'}}]},
            request=request,
        )

    client = OpenAICompatibleClient(
        resolver=resolver_for_public,
        transport=httpx.MockTransport(handler),
    )
    await client.complete_json(
        config(),
        messages=[{"role": "user", "content": "test"}],
        schema=CandidateOutput,
    )

    body = captured["body"]
    assert isinstance(body, dict)
    assert body["max_tokens"] == 4096
    assert "json_schema" in json.dumps(body["messages"], ensure_ascii=False)


@pytest.mark.asyncio
async def test_json_output_accepts_markdown_fence() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "content": '```json\n{"text":"秋色满江"}\n```'
                        }
                    }
                ]
            },
            request=request,
        )

    client = OpenAICompatibleClient(
        resolver=resolver_for_public,
        transport=httpx.MockTransport(handler),
    )
    output = await client.complete_json(
        config(),
        messages=[{"role": "user", "content": "test"}],
        schema=CandidateOutput,
    )

    assert output == {"text": "秋色满江"}


@pytest.mark.asyncio
async def test_empty_json_response_is_retried_once() -> None:
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        content = (
            ""
            if calls == 1
            else json.dumps({"text": "第二次返回成功"})
        )
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": content}}]},
            request=request,
        )

    client = OpenAICompatibleClient(
        resolver=resolver_for_public,
        transport=httpx.MockTransport(handler),
    )
    output = await client.complete_json(
        config(),
        messages=[{"role": "user", "content": "test"}],
        schema=CandidateOutput,
    )

    assert calls == 2
    assert output == {"text": "第二次返回成功"}


@pytest.mark.asyncio
async def test_invalid_json_is_model_output_invalid() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": "not-json"}}]},
            request=request,
        )

    client = OpenAICompatibleClient(
        resolver=resolver_for_public,
        transport=httpx.MockTransport(handler),
    )

    with pytest.raises(ModelOutputInvalid):
        await client.complete_json(
            config(),
            messages=[{"role": "user", "content": "test"}],
            schema=CandidateOutput,
        )


@pytest.mark.asyncio
async def test_redirect_and_errors_do_not_echo_key(caplog: pytest.LogCaptureFixture) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            302,
            headers={"Location": "https://127.0.0.1/internal"},
            request=request,
        )

    caplog.set_level(logging.INFO)
    client = OpenAICompatibleClient(
        resolver=resolver_for_public,
        transport=httpx.MockTransport(handler),
    )

    with pytest.raises(LlmRequestError) as captured:
        await client.complete_json(
            config(),
            messages=[{"role": "user", "content": "test"}],
            schema=CandidateOutput,
        )

    assert "secret-one-time-key" not in str(captured.value)
    assert "secret-one-time-key" not in "\n".join(record.getMessage() for record in caplog.records)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("status_code", "expected"),
    [
        (400, "模型名称"),
        (401, "API Key"),
        (404, "Base URL"),
        (429, "限流"),
    ],
)
async def test_provider_errors_are_actionable_and_key_safe(
    status_code: int,
    expected: str,
) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            status_code,
            json={
                "error": {
                    "code": "invalid_request_error",
                    "message": "provider details that must not be echoed",
                }
            },
            request=request,
        )

    client = OpenAICompatibleClient(
        resolver=resolver_for_public,
        transport=httpx.MockTransport(handler),
    )

    with pytest.raises(LlmRequestError) as captured:
        await client.complete_json(
            config(),
            messages=[{"role": "user", "content": "test"}],
            schema=CandidateOutput,
        )

    message = str(captured.value)
    assert expected in message
    assert f"（{status_code}）" in message
    assert "provider details that must not be echoed" not in message
    assert "secret-one-time-key" not in message
