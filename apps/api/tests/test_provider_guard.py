import socket

import pytest

from app.security.provider_guard import ProviderUrlError, validate_provider_base_url


def resolver_for(*addresses: str):
    def resolve(host: str, port: int, *, type: int):
        return [
            (socket.AF_INET6 if ":" in address else socket.AF_INET, type, 6, "", (address, port))
            for address in addresses
        ]

    return resolve


@pytest.mark.parametrize(
    "url",
    [
        "http://api.example.com/v1",
        "https://localhost/v1",
        "https://127.0.0.1/v1",
        "https://[::1]/v1",
        "https://169.254.169.254/v1",
    ],
)
def test_provider_guard_rejects_unsafe_urls(url: str) -> None:
    with pytest.raises(ProviderUrlError):
        validate_provider_base_url(url)


def test_provider_guard_rejects_dns_to_private_network() -> None:
    with pytest.raises(ProviderUrlError):
        validate_provider_base_url(
            "https://provider.example/v1",
            resolver=resolver_for("10.0.0.2"),
        )


def test_provider_guard_allows_public_https_host() -> None:
    validate_provider_base_url(
        "https://provider.example/v1",
        resolver=resolver_for("93.184.216.34"),
    )
