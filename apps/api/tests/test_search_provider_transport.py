import httpx
import pytest

from app.services.search_providers.base import (
    SearchProviderError,
    safe_json_request,
)


@pytest.mark.asyncio
async def test_provider_redirect_is_rejected() -> None:
    transport = httpx.MockTransport(
        lambda request: httpx.Response(
            302,
            headers={"Location": "https://127.0.0.1/internal"},
            request=request,
        )
    )
    async with httpx.AsyncClient(transport=transport, follow_redirects=False) as client:
        with pytest.raises(SearchProviderError, match="redirect"):
            await safe_json_request(
                "POST",
                "https://search.example/api",
                json_body={"query": "秋"},
                client=client,
            )


@pytest.mark.asyncio
async def test_provider_timeout_is_mapped_generically() -> None:
    def timeout(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(timeout)) as client:
        with pytest.raises(SearchProviderError, match="failed"):
            await safe_json_request(
                "GET",
                "https://search.example/api",
                client=client,
            )
