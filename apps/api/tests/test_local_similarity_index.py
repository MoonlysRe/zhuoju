from app.schemas.similarity import SimilarityRequest
from app.services.similarity_service import (
    LocalPoetrySimilarityIndex,
    SimilarityService,
)

MATERIALS = [
    {
        "id": "line-1",
        "lineText": "不知細葉誰裁出",
        "searchText": "不知细叶谁裁出",
        "title": "詠柳",
        "author": "賀知章",
        "dynasty": "唐",
        "sourceName": "palemoky/chinese-poetry@fixed",
        "sourceUrl": "https://example.test/line-1",
    },
    {
        "id": "line-2",
        "lineText": "二月春風似剪刀",
        "searchText": "二月春风似剪刀",
        "title": "詠柳",
        "author": "賀知章",
        "dynasty": "唐",
        "sourceName": "palemoky/chinese-poetry@fixed",
        "sourceUrl": "https://example.test/line-2",
    },
    {
        "id": "line-3",
        "lineText": "空山新雨後",
        "searchText": "空山新雨后",
        "title": "山居秋暝",
        "author": "王維",
        "dynasty": "唐",
        "sourceName": "palemoky/chinese-poetry@fixed",
        "sourceUrl": "https://example.test/line-3",
    },
]


def unavailable_engine():
    raise RuntimeError("DATABASE_URL is not configured.")


async def test_local_similarity_uses_simplified_queries_and_returns_sources() -> None:
    index = LocalPoetrySimilarityIndex(MATERIALS)


    service = SimilarityService(
        local_index=index,
        engine_factory=unavailable_engine,
    )
    response = await service.check(
        SimilarityRequest(text="不知细叶谁裁出", limit=8)
    )

    assert response.matches[0].level == "exact"
    assert response.matches[0].source.lineText == "不知細葉誰裁出"
    assert response.matches[0].source.sourceName == "palemoky/chinese-poetry@fixed"


async def test_local_similarity_finds_simplified_near_match() -> None:
    service = SimilarityService(
        local_index=LocalPoetrySimilarityIndex(MATERIALS), engine_factory=unavailable_engine
    )
    response = await service.check(SimilarityRequest(text="二月春风似剪裁", limit=8))

    assert response.matches[0].level == "one_char"
    assert response.matches[0].source.lineText == "二月春風似剪刀"
