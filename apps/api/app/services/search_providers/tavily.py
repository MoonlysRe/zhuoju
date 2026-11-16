from app.schemas.evidence import WebEvidence
from app.security.url_guard import assert_safe_https_url
from app.services.search_providers.base import safe_json_request


class TavilyProvider:
    async def search(
        self,
        query: str,
        api_key: str,
        base_url: str | None,
        limit: int,
    ) -> list[WebEvidence]:
        url = f"{(base_url or 'https://api.tavily.com').rstrip('/')}/search"
        assert_safe_https_url(url)
        payload = await safe_json_request(
            "POST",
            url,
            json_body={
                "api_key": api_key,
                "query": query,
                "max_results": limit,
                "include_answer": False,
            },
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
