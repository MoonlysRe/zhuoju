from app.schemas.evidence import WebEvidence
from app.security.url_guard import assert_safe_https_url
from app.services.search_providers.base import safe_json_request


class SerperProvider:
    async def search(
        self,
        query: str,
        api_key: str,
        base_url: str | None,
        limit: int,
    ) -> list[WebEvidence]:
        url = f"{(base_url or 'https://google.serper.dev').rstrip('/')}/search"
        assert_safe_https_url(url)
        payload = await safe_json_request(
            "POST",
            url,
            headers={"X-API-KEY": api_key},
            json_body={"q": query, "num": limit},
        )
        return [
            WebEvidence(
                title=str(item.get("title", "")),
                excerpt=str(item.get("snippet", "")),
                url=str(item.get("link", "")),
                retrievedAt="",
                domain="",
                sourceTier="web",
            )
            for item in payload.get("organic", [])
            if isinstance(item, dict)
        ]
