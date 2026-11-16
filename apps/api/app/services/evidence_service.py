from __future__ import annotations

import html
import ipaddress
import re
from datetime import UTC, datetime
from urllib.parse import urlsplit

from app.schemas.evidence import EvidenceRequest, EvidenceResponse, WebEvidence
from app.services.search_providers.base import SearchProvider
from app.services.search_providers.searxng import SearxngProvider
from app.services.search_providers.serper import SerperProvider
from app.services.search_providers.tavily import TavilyProvider

TAG_PATTERN = re.compile(r"<[^>]+>")
WHITESPACE_PATTERN = re.compile(r"\s+")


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


def sanitize_web_results(items: list[WebEvidence]) -> list[WebEvidence]:
    sanitized: list[WebEvidence] = []
    retrieved_at = datetime.now(UTC).isoformat()
    for item in items:
        url = _public_web_url(item.url)
        if not url:
            continue
        sanitized.append(
            WebEvidence(
                title=_clean_text(item.title, 200) or "未命名网页",
                excerpt=_clean_text(item.excerpt, 500),
                url=url,
                retrievedAt=item.retrievedAt or retrieved_at,
                domain=urlsplit(url).hostname or "",
                sourceTier="web",
            )
        )
    return sanitized


class EvidenceService:
    def __init__(self, providers: dict[str, SearchProvider] | None = None) -> None:
        self.providers = providers or {
            "tavily": TavilyProvider(),
            "serper": SerperProvider(),
            "searxng": SearxngProvider(),
        }

    async def search(
        self,
        request: EvidenceRequest,
        *,
        api_key: str,
    ) -> EvidenceResponse:
        provider = self.providers[request.provider]
        results = await provider.search(
            request.query,
            api_key,
            str(request.baseUrl) if request.baseUrl else None,
            request.limit,
        )
        return EvidenceResponse(items=sanitize_web_results(results)[: request.limit])
