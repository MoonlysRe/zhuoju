from __future__ import annotations

from app.security.url_guard import Resolver, UnsafeUrlError, assert_safe_https_url


class ProviderUrlError(ValueError):
    """Raised for unsafe custom provider endpoints."""


def validate_provider_base_url(url: str, resolver: Resolver | None = None) -> None:
    if len(url) > 2048:
        raise ProviderUrlError("Provider URL is too long.")
    try:
        assert_safe_https_url(url, resolver=resolver)
    except UnsafeUrlError:
        raise ProviderUrlError("Provider URL must resolve to a public HTTPS endpoint.") from None
