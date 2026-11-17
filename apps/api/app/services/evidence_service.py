from __future__ import annotations

import html
import ipaddress
import re
from datetime import UTC, datetime
from urllib.parse import urlsplit

import httpx
from pydantic import BaseModel, ConfigDict, Field

from app.schemas.evidence import EvidenceRequest, EvidenceResponse, WebEvidence
from app.services.llm.base import LlmConfig

TAG_PATTERN = re.compile(r"<[^>]+>")
WHITESPACE_PATTERN = re.compile(r"\s+")
MAX_RESPONSE_BYTES = 4 * 1024 * 1024


class DeepSeekSearchError(RuntimeError):
    pass


class DeepSeekSearchResult(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: str = ""
    url: str
    snippet: str = ""
    summary: str = ""
    site_name: str | None = None
    date: str | None = None
    authority: int = -1
    rerank_score: float = 0


class DeepSeekSearchPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    results: list[DeepSeekSearchResult] = Field(default_factory=list)


def _clean_text(value: str, maximum: int) -> str:
    without_tags = TAG_PATTERN.sub(" ", value)
    return WHITESPACE_PATTERN.sub(" ", html.unescape(without_tags)).strip()[:maximum]


def _public_web_url(value: str) -> str | None:
    parsed = urlsplit(value)
    if parsed.scheme != "https" or not parsed.hostname:
        return None
    hostname = parsed.hostname.lower()
    if hostname == "localhost" or hostname.endswith(".local"):
        return None
    try:
        address = ipaddress.ip_address(hostname)
    except ValueError:
        return value
    return value if address.is_global else None


def _search_endpoint(base_url: str) -> str:
    parsed = urlsplit(base_url)
    if parsed.scheme != "https" or parsed.hostname != "api.deepseek.com":
        raise DeepSeekSearchError("DeepSeek 搜索 Base URL 必须是 https://api.deepseek.com。")
    base = base_url.rstrip("/")
    return f"{base}/tools/search" if base.endswith("/v1") else f"{base}/v1/tools/search"


def _search_error(status_code: int) -> str:
    if status_code == 401:
        return "DeepSeek 搜索鉴权失败（401）。请检查后台 API Key。"
    if status_code == 402:
        return "DeepSeek 账户余额不足（402）。请充值后重试。"
    if status_code == 429:
        return "DeepSeek 搜索 QPS 超限（429）。请稍后重试。"
    if status_code >= 500:
        return f"DeepSeek 搜索暂时不可用（{status_code}）。"
    return f"DeepSeek 搜索请求失败（{status_code}）。"


class EvidenceService:
    def __init__(self, *, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.transport = transport

    async def search(
        self,
        request: EvidenceRequest,
        config: LlmConfig,
    ) -> EvidenceResponse:
        endpoint = _search_endpoint(config.baseUrl)
        timeout = httpx.Timeout(connect=10.0, read=30.0, write=30.0, pool=10.0)
        try:
            async with httpx.AsyncClient(
                timeout=timeout,
                follow_redirects=False,
                transport=self.transport,
            ) as client:
                response = await client.post(
                    endpoint,
                    headers={
                        "Authorization": f"Bearer {config.apiKey.get_secret_value()}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "query": request.query,
                        "count": request.limit,
                        "need_content": False,
                    },
                )
        except httpx.HTTPError:
            raise DeepSeekSearchError("无法连接 DeepSeek 搜索服务，请检查网络。") from None

        if 300 <= response.status_code < 400:
            raise DeepSeekSearchError("DeepSeek 搜索返回了不允许的重定向。")
        if response.status_code >= 400:
            raise DeepSeekSearchError(_search_error(response.status_code))
        if len(response.content) > MAX_RESPONSE_BYTES:
            raise DeepSeekSearchError("DeepSeek 搜索结果超过 4MB 上限。")

        try:
            payload = DeepSeekSearchPayload.model_validate(response.json())
        except (ValueError, TypeError) as error:
            raise DeepSeekSearchError("DeepSeek 搜索结果格式不正确。") from error

        retrieved_at = datetime.now(UTC).isoformat()
        items: list[WebEvidence] = []
        for result in payload.results:
            url = _public_web_url(result.url)
            if not url:
                continue
            items.append(
                WebEvidence(
                    title=_clean_text(result.title, 200) or "未命名网页",
                    excerpt=_clean_text(result.summary or result.snippet, 500),
                    url=url,
                    retrievedAt=retrieved_at,
                    domain=urlsplit(url).hostname or "",
                    siteName=_clean_text(result.site_name or "", 120) or None,
                    publishedAt=result.date,
                    authority=result.authority,
                    relevanceScore=result.rerank_score,
                )
            )
        return EvidenceResponse(items=items[: request.limit])
