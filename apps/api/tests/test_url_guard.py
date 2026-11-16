import socket

import pytest

from app.security.url_guard import UnsafeUrlError, assert_safe_https_url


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
        "http://example.com/v1",
        "https://localhost/v1",
        "https://127.0.0.1/v1",
        "https://10.0.0.1/v1",
        "https://169.254.169.254/latest/meta-data",
        "https://100.100.100.200/latest/meta-data",
        "https://[::1]/v1",
        "https://metadata.google.internal/v1",
    ],
)
def test_rejects_unsafe_protocols_and_addresses(url: str) -> None:
    with pytest.raises(UnsafeUrlError):
        assert_safe_https_url(url)


def test_rejects_hostname_that_resolves_to_private_address() -> None:
    with pytest.raises(UnsafeUrlError, match="private|non-public|DNS"):
        assert_safe_https_url(
            "https://provider.example/v1",
            resolver=resolver_for("192.168.1.12"),
        )


def test_rejects_when_any_dns_result_is_non_public() -> None:
    with pytest.raises(UnsafeUrlError):
        assert_safe_https_url(
            "https://provider.example/v1",
            resolver=resolver_for("93.184.216.34", "127.0.0.1"),
        )


def test_allows_https_host_with_only_public_dns_results() -> None:
    assert_safe_https_url(
        "https://provider.example/v1",
        resolver=resolver_for("93.184.216.34", "2606:2800:220:1:248:1893:25c8:1946"),
    )
