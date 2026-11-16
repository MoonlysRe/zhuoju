from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

REDACTED = "[REDACTED]"
SECRET_KEY_MARKERS = (
    "authorization",
    "api_key",
    "apikey",
    "token",
    "secret",
    "password",
)
BEARER_PATTERN = re.compile(r"(?i)(Bearer\s+)[A-Za-z0-9._~+/=-]+")
SK_PATTERN = re.compile(r"\bsk-[A-Za-z0-9_-]+\b")
KEY_VALUE_PATTERN = re.compile(
    r"(?i)\b((?:api[_-]?key|secret|token|password)\s*[=:]\s*)([^\s,;]+)"
)


def _redact_text(value: str) -> str:
    redacted = BEARER_PATTERN.sub(rf"\1{REDACTED}", value)
    redacted = SK_PATTERN.sub(REDACTED, redacted)
    return KEY_VALUE_PATTERN.sub(rf"\1{REDACTED}", redacted)


def redact_secrets(value: Any) -> Any:
    if isinstance(value, str):
        return _redact_text(value)
    if isinstance(value, Mapping):
        result: dict[str, Any] = {}
        for key, item in value.items():
            normalized_key = str(key).lower()
            if any(marker in normalized_key for marker in SECRET_KEY_MARKERS):
                result[str(key)] = REDACTED
            else:
                result[str(key)] = redact_secrets(item)
        return result
    if isinstance(value, list):
        return [redact_secrets(item) for item in value]
    if isinstance(value, tuple):
        return tuple(redact_secrets(item) for item in value)
    return value
