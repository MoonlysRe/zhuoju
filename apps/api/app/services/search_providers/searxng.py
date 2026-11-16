from app.schemas.evidence import WebEvidence
from app.security.url_guard import assert_safe_https_url
from app.services.search_providers.base import SearchProviderError, safe_json_request


class SearxngProvider:
    async def search(
        self,
        query: str,
        api_key: str,
        base_url: str | None,
        limit: int,
    ) -> list[WebEvidence]:
        if not base_url:
            raise SearchProviderError("SearXNG requires an HTTPS base URL.")
        url = f"{base_url.rstrip('/')}/search"
        assert_safe_https_url(url)
        payload = await safe_json_request(
            "GET",
            url,
            headers={"X-API-Key": api_key} if api_key else {},
            params={"q": query, "format": "json", "limit": limit},
        )
        return [
            WebEvidence(
                title=str(item.get("title", "")),
                excerpt=str(item.get("content", "")),
                url=str(item.get("url", "")),
                retrievedAt="",
                domain="",
                sourceTier="web",
            )
            for item in payload.get("results", [])
            if isinstance(item, dict)
        ]
