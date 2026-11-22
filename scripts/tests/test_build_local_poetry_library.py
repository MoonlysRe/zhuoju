import hashlib
import json

from scripts.build_local_poetry_library import (
    download_selected_sources,
    extract_materials,
    limit_materials_evenly,
    load_curated_materials,
    load_werner_materials,
    merge_preferred_materials,
    select_source_files,
)


def test_select_source_files_is_deterministic_and_covers_both_dynasties() -> None:
    tree = [
        {
            "type": "blob",
            "path": f"全唐诗/poet.tang.{index * 1000}.json",
            "size": 100 + index,
            "sha": f"tang-{index}",
        }
        for index in range(5)
    ] + [
        {
            "type": "blob",
            "path": f"全唐诗/poet.song.{index * 1000}.json",
            "size": 200 + index,
            "sha": f"song-{index}",
        }
        for index in range(6)
    ] + [
        {
            "type": "blob",
            "path": "全唐诗/authors.tang.json",
            "size": 999,
            "sha": "authors",
        }
    ]

    selected = select_source_files(tree, tang_count=3, song_count=3)

    assert [item["path"] for item in selected] == [
        "全唐诗/poet.tang.0.json",
        "全唐诗/poet.tang.2000.json",
        "全唐诗/poet.tang.4000.json",
        "全唐诗/poet.song.0.json",
        "全唐诗/poet.song.2000.json",
        "全唐诗/poet.song.5000.json",
    ]


def test_extract_materials_preserves_original_and_adds_simplified_search_text() -> None:
    records = [
        {
            "id": "poem-1",
            "title": "山居",
            "author": "王維",
            "paragraphs": [
                "空山新雨後，天氣晚來秋。",
                "不知細葉誰裁出，二月春風似剪刀。",
                "太短。",
            ],
        }
    ]

    materials = extract_materials(
        records,
        dynasty="唐",
        source_name="palemoky/chinese-poetry@fixed",
        source_url="https://raw.example/poem.json",
        data_version="2026.11.21",
    )

    assert [item["lineText"] for item in materials] == [
        "空山新雨後",
        "天氣晚來秋",
        "不知細葉誰裁出",
        "二月春風似剪刀",
    ]
    assert [item["searchText"] for item in materials] == [
        "空山新雨后",
        "天气晚来秋",
        "不知细叶谁裁出",
        "二月春风似剪刀",
    ]
    assert materials[0]["author"] == "王維"
    assert materials[0]["sourceTier"] == "secondary"
    assert materials[0]["dataVersion"] == "2026.11.21"
    assert len({item["id"] for item in materials}) == 4


def test_download_selected_sources_reuses_matching_files(
    tmp_path, monkeypatch
) -> None:
    payloads = {
        "poet.tang.0.json": b"[]",
        "poet.song.0.json": b"[1]",
    }

    def git_blob_sha(payload: bytes) -> str:
        return hashlib.sha1(
            f"blob {len(payload)}\0".encode("ascii") + payload
        ).hexdigest()

    selected = [
        {
            "path": "全唐诗/poet.tang.0.json",
            "size": len(payloads["poet.tang.0.json"]),
            "sha": git_blob_sha(payloads["poet.tang.0.json"]),
        },
        {
            "path": "全唐诗/poet.song.0.json",
            "size": len(payloads["poet.song.0.json"]),
            "sha": git_blob_sha(payloads["poet.song.0.json"]),
        },
    ]

    def fake_fetch(url: str) -> bytes:
        return payloads[url.rsplit("/", 1)[-1]]

    monkeypatch.setattr(
        "scripts.build_local_poetry_library.fetch_bytes",
        fake_fetch,
    )
    manifest_path = tmp_path / "manifest.json"
    first = download_selected_sources(
        selected,
        raw_dir=tmp_path / "raw",
        manifest_path=manifest_path,
        data_version="test",
    )

    def should_not_fetch(_url: str) -> bytes:
        raise AssertionError("matching source file should be reused")

    monkeypatch.setattr(
        "scripts.build_local_poetry_library.fetch_bytes",
        should_not_fetch,
    )
    second = download_selected_sources(
        selected,
        raw_dir=tmp_path / "raw",
        manifest_path=manifest_path,
        data_version="test",
    )

    assert [item["path"] for item in second] == [item["path"] for item in first]
    assert [item["sha256"] for item in second] == [
        item["sha256"] for item in first
    ]


def test_limit_materials_evenly_keeps_corpus_wide_coverage() -> None:
    materials = [{"id": f"line-{index}"} for index in range(10)]

    limited = limit_materials_evenly(materials, 4)

    assert [item["id"] for item in limited] == [
        "line-0",
        "line-3",
        "line-6",
        "line-9",
    ]


def test_zero_material_limit_keeps_the_complete_corpus() -> None:
    materials = [{"id": f"line-{index}"} for index in range(10)]

    assert limit_materials_evenly(materials, 0) == materials


def test_werner_csv_loader_preserves_original_and_deduplicates(tmp_path) -> None:
    source = tmp_path / "唐.csv"
    source.write_text(
        '"题目","朝代","作者","内容"\n'
        '"山居","唐","王維","空山新雨後，天氣晚來秋。"\n'
        '"山居","唐","王維","空山新雨後，天氣晚來秋。"\n'
        '"现代诗","现代","今人","不应进入。"\n',
        encoding="utf-8-sig",
    )

    materials = load_werner_materials([source], data_version="test-v1")

    assert [item["lineText"] for item in materials] == [
        "空山新雨後",
        "天氣晚來秋",
    ]
    assert [item["searchText"] for item in materials] == [
        "空山新雨后",
        "天气晚来秋",
    ]
    assert materials[0]["sourceName"].startswith("Werneror/Poetry@")
    assert materials[0]["sourceUrl"].endswith(
        "4cfe49c06858e00d15f84d192fe5294295f79689"
    )


def test_werner_loader_keeps_distinct_works_that_share_a_line(tmp_path) -> None:
    source = tmp_path / "宋.csv"
    source.write_text(
        '"题目","朝代","作者","内容"\n'
        '"同题","宋","作者","一江春水向东流。"\n'
        '"同题","宋","作者","一江春水向东流。，另作不同。"\n',
        encoding="utf-8-sig",
    )

    materials = load_werner_materials([source], data_version="test-v1")

    assert [item["lineText"] for item in materials].count("一江春水向东流") == 2
    assert len({item["id"] for item in materials}) == 2


def test_werner_loader_caps_during_import_for_bounded_memory(tmp_path) -> None:
    rows = ['"题目","朝代","作者","内容"']
    suffixes = "甲乙丙丁戊己庚辛"
    rows.extend(
        f'"诗{index}","唐","作者","春江花月夜{suffixes[index]}影"'
        for index in range(8)
    )
    source = tmp_path / "唐.csv"
    source.write_text("\n".join(rows) + "\n", encoding="utf-8-sig")

    materials = load_werner_materials(
        [source],
        data_version="test-v1",
        maximum=4,
    )

    assert len(materials) == 4
    assert [item["title"] for item in materials] == [
        "诗0",
        "诗2",
        "诗5",
        "诗7",
    ]


def test_curated_core_pack_is_loaded_before_sampled_materials(tmp_path) -> None:
    curated_path = tmp_path / "core.json"
    curated_path.write_text(
        json.dumps(
            [
                {
                    "id": "core-shanju",
                    "title": "山居秋暝",
                    "author": "王維",
                    "dynasty": "唐",
                    "sourceName": "維基文庫",
                    "sourceUrl": "https://zh.wikisource.org/zh-hans/山居秋暝",
                    "paragraphs": ["空山新雨後，天氣晚來秋。"],
                }
            ],
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    curated = load_curated_materials(
        curated_path,
        data_version="test",
    )
    merged = merge_preferred_materials(
        curated,
        [
            {
                "id": "sampled",
                "title": "山居秋暝",
                "author": "王維",
                "dynasty": "唐",
                "sourceName": "sampled",
                "lineText": "空山新雨後",
                "searchText": "空山新雨后",
            }
        ],
    )

    assert curated[0]["lineText"] == "空山新雨後"
    assert curated[0]["searchText"] == "空山新雨后"
    assert [item["id"] for item in merged].count("core-shanju:0:0") == 1
    assert all(item["id"] != "sampled" for item in merged)
