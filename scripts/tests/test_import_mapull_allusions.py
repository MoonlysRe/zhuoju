from scripts.import_mapull_allusions import (
    build_allusion_record,
    select_idiom_records,
)


def idiom(
    word: str,
    *,
    source_book: str = "唐·李白《古风》",
    source_text: str = "原文有典。",
    example_book: str = "宋·陆游《剑南诗稿》",
    example_text: str = "诗中以～寄意。",
    explanation: str = "用于表达怀古、羁旅与怅惘。",
) -> dict:
    return {
        "word": word,
        "pinyin": "test",
        "abbr": "test",
        "explanation": explanation,
        "source": {"text": source_text, "book": source_book},
        "example": {"text": example_text, "book": example_book},
    }


def test_selects_unique_four_character_entries_with_two_classical_citations() -> None:
    rows = [
        idiom("庄周梦蝶"),
        idiom("庄周梦蝶"),
        idiom("现代词语", source_book="现代汉语词典"),
        idiom("只有出处", example_book="", example_text=""),
        idiom("太长的词条名称"),
    ]

    selected = select_idiom_records(rows, limit=10)

    assert [row["word"] for row in selected] == ["庄周梦蝶"]


def test_builds_source_bound_record_and_expands_example_placeholder() -> None:
    record = build_allusion_record(
        idiom(
            "庄周梦蝶",
            source_text="昔者庄周梦为胡蝶，栩栩然胡蝶也。",
            example_text="梦里～，醒来犹疑。",
        ),
        source_hash="a" * 64,
        data_version="2026.11.22",
        verified_at="2026-11-22T00:00:00Z",
    )

    assert record["id"].startswith("allusion-mapull-")
    assert record["status"] == "verified"
    assert record["creationMethod"] == "machine_extracted_verified"
    assert record["origin"]["sourceTitle"] == "古风"
    assert record["origin"]["sourceHash"] == "a" * 64
    assert record["examples"][0]["text"] == "梦里庄周梦蝶，醒来犹疑。"
    assert record["examples"][0]["dynasty"] == "宋"
    assert record["themes"]
    assert record["emotions"]
    assert record["scenes"]


def test_selection_is_deterministic_and_honours_limit() -> None:
    suffixes = "甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉"
    rows = [
        idiom(f"典故{suffixes[index]}{suffixes[(index + 1) % len(suffixes)]}")
        for index in range(20)
    ]

    first = select_idiom_records(rows, limit=8)
    second = select_idiom_records(list(reversed(rows)), limit=8)

    assert [row["word"] for row in first] == [row["word"] for row in second]
    assert len(first) == 8


def test_generic_character_matches_do_not_create_false_theme_categories() -> None:
    record = build_allusion_record(
        idiom(
            "奉使四方",
            source_text="遣使四方，以观民风。",
            example_text="奉使四方，不辱君命。",
            explanation="指官员奉命出使并办理政务。",
        ),
        source_hash="a" * 64,
        data_version="2026.11.22",
        verified_at="2026-11-22T00:00:00Z",
    )

    assert record["category"] != "爱情"
    assert record["category"] != "佛道"
    assert "爱情" not in record["themes"]
    assert "佛道" not in record["themes"]


def test_omits_optional_citation_fields_when_source_has_no_author() -> None:
    record = build_allusion_record(
        idiom(
            "见贤思齐",
            source_book="《论语·里仁》",
            example_book="《晋书·王浑传》",
        ),
        source_hash="a" * 64,
        data_version="2026.11.22",
        verified_at="2026-11-22T00:00:00Z",
    )

    assert "author" not in record["origin"]
    assert "dynasty" not in record["origin"]
    assert "author" not in record["examples"][0]
    assert "dynasty" not in record["examples"][0]


def test_prioritizes_canonical_allusions_when_limits_are_tight() -> None:
    selected = select_idiom_records(
        [idiom("普通典故"), idiom("庄周梦蝶")],
        limit=1,
    )

    assert [row["word"] for row in selected] == ["庄周梦蝶"]
