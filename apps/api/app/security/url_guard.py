from __future__ import annotations

import ipaddress
import socket
from collections.abc import Callable
from urllib.parse import urlsplit

Resolver = Callable[..., list[tuple[object, ...]]]

BLOCKED_HOSTNAMES = {
    "localhost",
    "metadata.google.internal",
    "metadata",
}


class UnsafeUrlError(ValueError):
    """Raised when a custom provider URL could reach a non-public target."""


def _default_resolver(host: str, port: int, *, type: int) -> list[tuple[object, ...]]:
    return socket.getaddrinfo(host, port, type=type)


def _is_public(address: str) -> bool:
    try:
        parsed = ipaddress.ip_address(address.split("%", 1)[0])
    except ValueError:
        return False
    return parsed.is_global


def assert_safe_https_url(url: str, resolver: Resolver | None = None) -> None:
    parsed = urlsplit(url)
    if parsed.scheme.lower() != "https":
        raise UnsafeUrlError("Custom provider URLs must use HTTPS.")
    if not parsed.hostname:
        raise UnsafeUrlError("Custom provider URL must include a host.")
    if parsed.username or parsed.password:
        raise UnsafeUrlError("Credentials are not allowed in provider URLs.")

    hostname = parsed.hostname.rstrip(".").lower()
    if hostname in BLOCKED_HOSTNAMES or hostname.endswith((".localhost", ".local")):
        raise UnsafeUrlError("Local and metadata hostnames are not allowed.")

    try:
        direct_ip = ipaddress.ip_address(hostname)
    except ValueError:
        direct_ip = None
    if direct_ip is not None:
        if not direct_ip.is_global:
            raise UnsafeUrlError(
                "Private, loopback, link-local, and metadata IPs are not allowed."
            )
        return

    port = parsed.port or 443
    resolve = resolver or _default_resolver
    try:
        answers = resolve(hostname, port, type=socket.SOCK_STREAM)
    except OSError as error:
        raise UnsafeUrlError("Provider hostname could not be resolved safely.") from error

    addresses = []
    for answer in answers:
        if len(answer) < 5:
            continue
        sockaddr = answer[4]
        if isinstance(sockaddr, tuple) and sockaddr:
            addresses.append(str(sockaddr[0]))

    if not addresses:
        raise UnsafeUrlError("Provider hostname returned no DNS addresses.")
    if any(not _is_public(address) for address in addresses):
        raise UnsafeUrlError("Provider DNS resolves to a private or non-public address.")
