from app.schemas.search import SearchRequest
from app.services.search import SearchCandidate, fuse_and_rank


def candidates() -> list[SearchCandidate]:
    return [
        SearchCandidate(
            id="a",
            lineText="秋色满江天欲暮",
            title="秋江甲",
            author="同一作者",
            dynasty="唐",
            sourceName="A",
            sourceTier="primary",
            sourceUrl="https://example.org/a",
            lineLength=7,
        ),
        SearchCandidate(
            id="b",
            lineText="孤帆一片日边来",
            title="秋江乙",
            author="同一作者",
            dynasty="宋",
            sourceName="B",
            sourceTier="secondary",
            sourceUrl="https://example.org/b",
            lineLength=7,
        ),
        SearchCandidate(
            id="c",
            lineText="空山新雨后",
            title="山居",
            author="另一作者",
            dynasty="唐",
            sourceName="C",
            sourceTier="primary",
            sourceUrl="https://example.org/c",
            lineLength=5,
        ),
        SearchCandidate(
            id="d",
            lineText="秋风吹不尽",
            title="秋风",
            author="同一作者",
            dynasty="唐",
            sourceName="D",
            sourceTier="ai_association",
            sourceUrl=None,
            lineLength=5,
        ),
    ]


def test_keyword_semantic_and_hybrid_modes() -> None:
    items = candidates()
    keyword = fuse_and_rank(
        items,
        keyword_ids=["a", "b"],
        semantic_ids=[],
        request=SearchRequest(query="秋", mode="keyword"),
    )
    semantic = fuse_and_rank(
        items,
        keyword_ids=[],
        semantic_ids=["d", "c"],
        request=SearchRequest(query="秋", mode="semantic"),
    )
    hybrid = fuse_and_rank(
        items,
        keyword_ids=["a", "b"],
        semantic_ids=["d", "c"],
        request=SearchRequest(query="秋", mode="hybrid"),
    )

    assert [item.id for item in keyword] == ["a", "b"]
    assert [item.id for item in semantic] == ["d", "c"]
    hybrid_ids = {item.id for item in hybrid}
    assert {"a", "c"} <= hybrid_ids
    assert len(hybrid_ids) == 3
    assert sum(item.author == "同一作者" for item in hybrid) <= 2


def test_filters_apply_before_limit() -> None:
    items = fuse_and_rank(
        candidates(),
        keyword_ids=["a", "b", "c", "d"],
        semantic_ids=[],
        request=SearchRequest(
            query="秋",
            mode="keyword",
            limit=1,
            dynasty="唐",
            line_length=5,
            source_tiers=["ai_association"],
        ),
    )

    assert [item.id for item in items] == ["d"]


def test_same_author_diversity_limits_first_eight_results() -> None:
    many = candidates() + [
        SearchCandidate(
            id=f"same-{index}",
            lineText=f"秋句{index}",
            title=f"题{index}",
            author="同一作者",
            dynasty="唐",
            sourceName="S",
            sourceTier="primary",
            sourceUrl="https://example.org/s",
            lineLength=5,
        )
        for index in range(4)
    ]

    ranked = fuse_and_rank(
        many,
        keyword_ids=[item.id for item in many],
        semantic_ids=[],
        request=SearchRequest(query="秋", mode="keyword", limit=20),
    )

    assert sum(item.author == "同一作者" for item in ranked[:8]) <= 2


def test_explicit_author_filter_exempts_diversity() -> None:
    ranked = fuse_and_rank(
        candidates(),
        keyword_ids=["a", "b", "d"],
        semantic_ids=[],
        request=SearchRequest(
            query="秋",
            mode="keyword",
            limit=20,
            author="同一作者",
        ),
    )

    assert [item.id for item in ranked] == ["a", "b", "d"]
