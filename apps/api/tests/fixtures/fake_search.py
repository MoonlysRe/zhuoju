from app.schemas.evidence import WebEvidence


class FakeSearchProvider:
    async def search(
        self,
        query: str,
        api_key: str,
        base_url: str | None,
        limit: int,
    ) -> list[WebEvidence]:
        return [
            WebEvidence(
                title=f"Result for {query}",
                excerpt="Short public excerpt only.",
                url="https://example.org/article",
                retrievedAt="2026-11-17T00:00:00Z",
                domain="example.org",
                sourceTier="web",
            )
        ][:limit]
