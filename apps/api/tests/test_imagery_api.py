from __future__ import annotations

import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from scripts.poetry_catalog import encode_poetry_catalog

import app.api.v1.imagery as imagery_module
from app.main import create_app
from app.schemas.imagery import ImageryRequest
from app.services.catalog_source import CatalogSource, clear_catalog_caches
from app.services.imagery_index import ImageryIndex, clear_imagery_index_cache
from app.services.imagery_service import ImageryService
from app.services.llm.backend_config import BackendConfigurationError
from app.services.llm.base import LlmConfig, LlmRequestError
from app.services.local_similarity_index import strip_separators
from app.services.material_corpus import get_default_material_corpus_repository
from app.services.poetry_catalog import decode_columnar_catalog
from app.services.similarity_service import load_default_local_similarity_index

FIXTURE_MANIFEST = (
    Path(__file__).resolve().parent / "fixtures" / "poetry-pack" / "latest.json"
)
QUERY = "江天暮雪压孤篷"


def clear_caches() -> None:
    get_default_material_corpus_repository.cache_clear()
    clear_catalog_caches()
    clear_imagery_index_cache()
    load_default_local_similarity_index.cache_clear()


@pytest.fixture(autouse=True)
def isolated_environment(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setenv("ZHUOJU_DATA_PACK_MANIFEST", str(FIXTURE_MANIFEST))
    monkeypatch.delenv("DATABASE_URL", raising=False)
    clear_caches()
    yield
    clear_caches()


def post_imagery(payload: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    with TestClient(create_app()) as client:
        response = client.post("/v1/imagery", json=payload)
    return response.status_code, response.json()


def test_imagery_finds_a_shared_image_in_the_fixture_pack() -> None:
    status, body = post_imagery({"text": QUERY, "limit": 6})

    assert status == 200
    data = body["data"]
    terms = {term["term"] for term in data["queryTerms"]}
    assert "雪" in terms
    titles = {match["source"]["title"] for match in data["matches"]}
    assert "江雪" in titles
    first = data["matches"][0]["source"]
    assert first["dynasty"] == "唐"
    assert first["sourceName"].startswith("palemoky/chinese-poetry")
    assert data["ai"]["status"] == "disabled"


def test_imagery_reports_shared_terms_for_every_match() -> None:
    status, body = post_imagery({"text": QUERY, "limit": 6})

    assert status == 200
    for match in body["data"]["matches"]:
        assert match["sharedTerms"], "every hit must explain which images it shares"
        assert match["score"] >= 0.25


def test_imagery_honours_the_limit() -> None:
    status, body = post_imagery({"text": QUERY, "limit": 1})

    assert status == 200
    assert len(body["data"]["matches"]) == 1


def test_imagery_returns_empty_terms_when_the_lexicon_matches_nothing() -> None:
    status, body = post_imagery({"text": "zzzz", "limit": 6})

    assert status == 200
    assert body["data"]["queryTerms"] == []
    assert body["data"]["matches"] == []


def test_imagery_returns_503_when_no_pack_is_installed(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    monkeypatch.setenv(
        "ZHUOJU_DATA_PACK_MANIFEST",
        str(tmp_path / "missing-pack" / "latest.json"),
    )
    clear_caches()

    status, body = post_imagery({"text": QUERY, "limit": 6})

    assert status == 503
    assert body["error"]["code"] == "IMAGERY_INDEX_UNAVAILABLE"
    assert body["error"]["message"]


def test_imagery_marks_ai_as_unconfigured_without_a_key(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def unconfigured(_request: object) -> LlmConfig:
        raise BackendConfigurationError("DeepSeek 尚未配置。")

    monkeypatch.setattr(imagery_module, "request_deepseek_config", unconfigured)

    status, body = post_imagery({"text": QUERY, "limit": 6, "useAi": True})

    assert status == 200
    assert body["data"]["ai"]["status"] == "unconfigured"
    assert body["data"]["matches"], "the local result must survive a missing key"


class FakeLlm:
    def __init__(self, verdict: str = "same_imagery") -> None:
        self.verdict = verdict
        self.calls = 0

    async def complete_json(
        self,
        config: LlmConfig | None,
        *,
        messages: list[dict[str, str]],
        schema: type,
        timeout: float = 90.0,
    ) -> dict[str, object]:
        self.calls += 1
        payload = json.loads(messages[-1]["content"])
        return {
            "judgements": [
                {
                    "id": payload["candidates"][0]["id"],
                    "level": self.verdict,
                    "reason": "同写雪夜孤舟",
                }
            ]
        }


class FailingLlm:
    async def complete_json(
        self,
        config: LlmConfig | None,
        *,
        messages: list[dict[str, str]],
        schema: type,
        timeout: float = 90.0,
    ) -> dict[str, object]:
        raise LlmRequestError("provider down")


def _client_with_service(service: ImageryService) -> TestClient:
    from app.api.v1.imagery import get_imagery_service

    app = create_app()
    app.dependency_overrides[get_imagery_service] = lambda: service
    return TestClient(app)


def test_imagery_applies_ai_verdicts_and_sorts_them_first(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    config = LlmConfig(
        providerName="deepseek",
        baseUrl="https://api.deepseek.com",
        model="deepseek-flash",
        apiKey="sk-test",
    )
    monkeypatch.setattr(imagery_module, "request_deepseek_config", lambda _request: config)
    llm = FakeLlm()

    client = _client_with_service(ImageryService(llm=llm))
    with client:
        response = client.post("/v1/imagery", json={"text": QUERY, "limit": 6, "useAi": True})

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["ai"]["status"] == "applied"
    assert llm.calls == 1
    assert data["matches"][0]["ai"]["level"] == "same_imagery"
    assert data["matches"][0]["ai"]["reason"] == "同写雪夜孤舟"


def test_imagery_keeps_local_results_when_the_model_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    config = LlmConfig(
        providerName="deepseek",
        baseUrl="https://api.deepseek.com",
        model="deepseek-flash",
        apiKey="sk-test",
    )
    monkeypatch.setattr(imagery_module, "request_deepseek_config", lambda _request: config)

    client = _client_with_service(ImageryService(llm=FailingLlm()))
    with client:
        response = client.post("/v1/imagery", json={"text": QUERY, "limit": 6, "useAi": True})

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["ai"]["status"] == "failed"
    assert data["matches"], "a model failure must not drop the local matches"
    assert all("ai" not in match or match["ai"] is None for match in data["matches"])


def _llm_config() -> LlmConfig:
    return LlmConfig(
        providerName="deepseek",
        baseUrl="https://api.deepseek.com",
        model="deepseek-flash",
        apiKey="sk-test",
    )


def _synthetic_imagery_index(lines: list[str]) -> ImageryIndex:
    materials = [
        {
            "id": f"poem-{position}:0",
            "lineText": text,
            "searchText": text,
            "title": "江雪",
            "author": "柳宗元",
            "dynasty": "唐",
            "lineLength": 5,
            "sourceName": "测试语料",
            "sourceUrl": "",
            "sourceTier": "secondary",
            "dataVersion": "test",
        }
        for position, text in enumerate(lines)
    ]
    catalog = decode_columnar_catalog(encode_poetry_catalog(materials, "test"))
    source = CatalogSource(
        catalog, tuple(strip_separators(text) for text in catalog.search_texts)
    )
    return ImageryIndex(source)


class RecordingLlm:
    def __init__(self, reply: Any = None) -> None:
        self.calls = 0
        self.candidates: list[dict[str, Any]] = []
        self.reply = reply

    async def complete_json(
        self,
        config: LlmConfig | None,
        *,
        messages: list[dict[str, str]],
        schema: type,
        timeout: float = 90.0,
    ) -> dict[str, object]:
        self.calls += 1
        payload = json.loads(messages[-1]["content"])
        self.candidates = payload["candidates"]
        if self.reply is not None:
            return {"judgements": self.reply(payload)}
        return {
            "judgements": [
                {
                    "id": self.candidates[0]["id"],
                    "level": "same_imagery",
                    "reason": "同写雪夜孤舟",
                }
            ]
        }


async def test_ai_review_gets_twelve_candidates_before_the_display_limit() -> None:
    llm = RecordingLlm(
        reply=lambda payload: [
            {
                "id": payload["candidates"][-1]["id"],
                "level": "same_imagery",
                "reason": "同写江雪",
            }
        ]
    )
    service = ImageryService(
        index=_synthetic_imagery_index(["江雪满江天"] * 14), llm=llm
    )

    result = await service.check(
        ImageryRequest(text="江雪", limit=6, useAi=True), _llm_config()
    )

    assert len(llm.candidates) == 12
    assert result.ai.status == "applied"
    assert len(result.matches) == 6
    assert result.matches[0].source.id == llm.candidates[-1]["id"]


@pytest.mark.parametrize(
    "reply",
    [
        lambda payload: [],
        lambda payload: [
            {"id": "not-a-candidate", "level": "same_imagery", "reason": "编造"}
        ],
    ],
    ids=["empty", "unknown-id"],
)
async def test_ai_review_with_no_applied_verdict_is_not_reported_as_applied(
    reply: Any,
) -> None:
    llm = RecordingLlm(reply=reply)
    service = ImageryService(llm=llm)

    result = await service.check(
        ImageryRequest(text=QUERY, limit=6, useAi=True), _llm_config()
    )

    assert llm.calls == 1
    assert result.ai.status == "failed"
    assert result.matches
    assert all(match.ai is None for match in result.matches)


async def test_ai_review_is_not_sent_when_the_lexicon_found_no_candidate() -> None:
    llm = RecordingLlm()
    service = ImageryService(llm=llm)

    result = await service.check(
        ImageryRequest(text="zzzz", limit=6, useAi=True), _llm_config()
    )

    assert llm.calls == 0
    assert result.ai.status == "disabled"
    assert result.matches == []


async def test_the_model_is_not_called_when_useai_is_false() -> None:
    llm = RecordingLlm()
    service = ImageryService(llm=llm)

    result = await service.check(
        ImageryRequest(text=QUERY, limit=6), _llm_config()
    )

    assert llm.calls == 0
    assert result.ai.status == "disabled"


@pytest.mark.parametrize(
    "payload",
    [
        {"text": ""},
        {"text": QUERY, "limit": 0},
        {"text": QUERY, "limit": 13},
        {"text": QUERY, "extra": True},
    ],
)
def test_imagery_rejects_invalid_payloads(payload: dict[str, Any]) -> None:
    status, _body = post_imagery(payload)

    assert status == 422
