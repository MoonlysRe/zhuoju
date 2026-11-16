from scripts.build_corpus import build_corpus


def test_build_corpus_rejects_modern_and_contemporary_records() -> None:
    records = [
        {
            "title": "古作",
            "author": "古人",
            "dynasty": "唐",
            "lines": ["空山新雨后", "天气晚来秋"],
            "sourceName": "fixed-source",
        },
        {
            "title": "现代作品",
            "author": "今人",
            "dynasty": "现代",
            "lines": ["不应进入语料"],
            "sourceName": "fixed-source",
        },
        {
            "title": "当代作品",
            "author": "今人",
            "dynasty": "当代",
            "lines": ["也不应进入语料"],
            "sourceName": "fixed-source",
        },
    ]

    corpus = build_corpus(records, data_version="test-v1")

    assert [item["title"] for item in corpus] == ["古作"]
    assert corpus[0]["dataVersion"] == "test-v1"


def test_build_corpus_is_deterministic() -> None:
    records = [
        {
            "title": "乙",
            "author": "作者乙",
            "dynasty": "宋",
            "lines": ["乙句"],
            "sourceName": "source",
        },
        {
            "title": "甲",
            "author": "作者甲",
            "dynasty": "唐",
            "lines": ["甲句"],
            "sourceName": "source",
        },
    ]

    first = build_corpus(records, data_version="test-v1")
    second = build_corpus(list(reversed(records)), data_version="test-v1")

    assert first == second
