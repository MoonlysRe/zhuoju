import pytest

from app.schemas.evidence import EvidenceRequest, WebEvidence
from app.services.evidence_service import EvidenceService, sanitize_web_results


class Provider:
    async def search(self, query, api_key, base_url, limit):
        return [
            WebEvidence(
                title="<b>标题</b>",
                excerpt="<script>bad</script>短摘录" + "长" * 900,
                url="https://museum.example/object/1",
                retrievedAt="2026-11-17T00:00:00Z",
                domain="museum.example",
                sourceTier="web",
            )
        ]


@pytest.mark.asyncio
async def test_web_results_never_upgrade_to_primary_and_are_length_limited() -> None:
    service = EvidenceService(providers={"tavily": Provider()})
    response = await service.search(
        EvidenceRequest(provider="tavily", query="秋江"),
        api_key="temporary-key",
    )

    item = response.items[0]
    assert item.sourceTier == "web"
    assert "<b>" not in item.title
    assert "<script>" not in item.excerpt
    assert len(item.excerpt) <= 500


def test_private_result_urls_are_rejected() -> None:
    unsafe = WebEvidence(
        title="unsafe",
        excerpt="private",
        url="https://127.0.0.1/internal",
        retrievedAt="2026-11-17T00:00:00Z",
        domain="127.0.0.1",
        sourceTier="web",
    )

    assert sanitize_web_results([unsafe]) == []
