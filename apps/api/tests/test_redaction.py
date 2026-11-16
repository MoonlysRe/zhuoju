from app.security.redaction import redact_secrets


def test_redacts_bearer_tokens_and_api_keys() -> None:
    value = redact_secrets(
        "Authorization: Bearer abc.def.ghi api_key=sk-secret123 key sk-another123"
    )

    assert "abc.def.ghi" not in value
    assert "sk-secret123" not in value
    assert "sk-another123" not in value
    assert value.count("[REDACTED]") >= 3


def test_redacts_mapping_without_changing_non_secret_values() -> None:
    value = redact_secrets(
        {
            "apiKey": "sk-secret123",
            "Authorization": "Bearer token",
            "status": "ok",
            "nested": {"model": "fake-model"},
        }
    )

    assert value["apiKey"] == "[REDACTED]"
    assert value["Authorization"] == "[REDACTED]"
    assert value["status"] == "ok"
    assert value["nested"] == {"model": "fake-model"}
