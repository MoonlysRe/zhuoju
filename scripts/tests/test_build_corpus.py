from scripts.build_corpus import build_corpus, normalize_poetry_rows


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


def test_build_corpus_removes_exact_duplicates_but_keeps_distinct_variants() -> None:
    record = {
        "title": "同题",
        "author": "同作者",
        "dynasty": "唐",
        "lines": ["第一句", "第二句"],
        "sourceName": "fixed-source",
    }

    corpus = build_corpus(
        [
            record,
            {**record, "lines": list(record["lines"])},
            {**record, "lines": ["另一版本"]},
            {**record, "author": "另一作者"},
        ],
        data_version="test-v1",
    )

    assert len(corpus) == 3
    assert {tuple(item["lines"]) for item in corpus} == {
        ("第一句", "第二句"),
        ("另一版本",),
    }


def test_build_corpus_covers_pre_qin_through_qing_and_blocks_modern() -> None:
    dynasties = [
        "先秦",
        "秦",
        "汉",
        "魏晋",
        "南北朝",
        "隋",
        "唐",
        "五代",
        "宋",
        "辽",
        "金",
        "元",
        "明",
        "清",
        "现代",
        "当代",
        "民国",
        "近现代",
    ]
    records = [
        {
            "title": f"作品{index}",
            "author": "作者",
            "dynasty": dynasty,
            "lines": ["测试诗句"],
            "sourceName": "fixed-source",
        }
        for index, dynasty in enumerate(dynasties)
    ]

    corpus = build_corpus(records, data_version="test-v1")

    assert len(corpus) == 14
    assert {item["dynasty"] for item in corpus} == set(dynasties[:14])


def test_normalizes_pre_qin_through_qing_and_removes_modern_periods() -> None:
    rows = [
        {
            "题目": "鹿鸣",
            "朝代": "先秦",
            "作者": "佚名",
            "内容": "呦呦鹿鸣，食野之苹。",
        },
        {
            "题目": "饮酒",
            "朝代": "魏晋",
            "作者": "陶渊明",
            "内容": "采菊东篱下，悠然见南山。",
        },
        {
            "题目": "秋思",
            "朝代": "元",
            "作者": "马致远",
            "内容": "夕阳西下，断肠人在天涯。",
        },
        {
            "题目": "现代作品",
            "朝代": "现代",
            "作者": "现代作者",
            "内容": "不应进入。",
        },
        {
            "题目": "当代作品",
            "朝代": "当代",
            "作者": "当代作者",
            "内容": "也不应进入。",
        },
    ]

    records = normalize_poetry_rows(rows, data_version="test-v1")

    assert {record["title"] for record in records} == {"鹿鸣", "饮酒", "秋思"}
    assert {record["dynasty"] for record in records} == {"先秦", "魏晋", "元"}
    assert all(record["dataVersion"] == "test-v1" for record in records)
