from __future__ import annotations

from typing import Protocol

import httpx

from app.schemas.evidence import WebEvidence

MAX_RESPONSE_BYTES = 2 * 1024 * 1024


class SearchProviderError(RuntimeError):
    pass


class SearchProvider(Protocol):
    async def search(
        self,
        query: str,
        api_key: str,
        base_url: str | None,
        limit: int,
    ) -> list[WebEvidence]: ...


async def safe_json_request(
    method: str,
    url: str,
    *,
    headers: dict[str, str] | None = None,
    json_body: dict[str, object] | None = None,
    params: dict[str, object] | None = None,
    client: httpx.AsyncClient | None = None,
) -> dict[str, object]:
    timeout = httpx.Timeout(connect=10.0, read=20.0, write=20.0, pool=10.0)
    try:
        if client is None:
            async with httpx.AsyncClient(
                timeout=timeout,
                follow_redirects=False,
            ) as temporary_client:
                response = await temporary_client.request(
                    method,
                    url,
                    headers=headers,
                    json=json_body,
                    params=params,
                )
        else:
            response = await client.request(
                method,
                url,
                headers=headers,
                json=json_body,
                params=params,
            )
    except httpx.HTTPError as error:
        raise SearchProviderError("Search provider request failed.") from error
    if 300 <= response.status_code < 400:
        raise SearchProviderError("Search provider redirects are not allowed.")
    if response.status_code >= 400:
        raise SearchProviderError(f"Search provider rejected the request ({response.status_code}).")
    if len(response.content) > MAX_RESPONSE_BYTES:
        raise SearchProviderError("Search response exceeded 2MB.")
    try:
        payload = response.json()
    except ValueError as error:
        raise SearchProviderError("Search provider returned invalid JSON.") from error
    if not isinstance(payload, dict):
        raise SearchProviderError("Search provider returned an unexpected payload.")
    return payload
