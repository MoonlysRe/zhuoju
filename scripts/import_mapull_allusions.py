from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any

if __package__ in {None, ""}:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.verify_allusions import validate_allusions

SOURCE_COMMIT = "e804ada333b68afddfdccbe8dcc938a72da157a7"
SOURCE_REPOSITORY = "mapull/chinese-dictionary"
SOURCE_LABEL = "chinese-dictionary 成语库"
SOURCE_URL = (
    "https://raw.githubusercontent.com/mapull/chinese-dictionary/"
    f"{SOURCE_COMMIT}/idiom/idiom.json"
)

FOUR_CJK = re.compile(r"^[\u3400-\u9fff]{4}$")
CITATION_TITLE = re.compile(r"《([^》]+)》")
DYNASTY_PREFIX = re.compile(
    r"^(先秦|战国|秦|西汉|东汉|汉|三国|魏|西晋|东晋|晋|"
    r"南朝|北朝|南北朝|隋|唐|五代|北宋|南宋|宋|元|明|清)"
)
MODERN_MARKERS = (
    "现代汉语",
    "当代",
    "鲁迅",
    "毛泽东",
    "郭沫若",
    "茅盾",
    "巴金",
    "老舍",
    "冰心",
    "朱自清",
    "梁实秋",
    "瞿秋白",
    "叶圣陶",
    "王朔",
    "金庸",
    "路遥",
    "姚雪垠",
    "李准",
    "刘凤舞",
)

THEME_RULES = (
    ("怀古", ("怀古", "古人", "昔日", "历史", "兴亡", "故国", "旧朝")),
    ("思乡", ("思乡", "故乡", "故园", "归客", "羁旅", "客舟")),
    ("离别", ("离别", "送别", "分手", "送行", "折柳", "关山")),
    ("爱情", ("爱情", "相思", "佳人", "美人", "红颜", "恋人", "夫妻")),
    ("山水", ("山", "江", "湖", "泉", "云", "舟")),
    ("田园", ("田", "园", "农", "桑麻")),
    ("梦", ("梦", "蝶", "魂", "寐")),
    ("佛道", ("佛", "禅", "僧", "道教", "神仙", "仙")),
    ("时令", ("春", "夏", "秋", "冬", "花", "月", "雪")),
    ("人生", ("生", "死", "老", "命", "身世")),
    ("仕途", ("仕途", "宦海", "官员", "功名", "朝堂")),
    ("战争", ("战争", "兵戈", "征战", "边塞", "旌旗", "铁马")),
    ("哲理", ("哲理", "是非", "穷通", "命运", "物我")),
    ("文学", ("诗文", "文章", "诗篇", "词章", "文辞", "笔墨")),
)

EMOTION_RULES = (
    ("愁", ("愁", "忧", "郁", "怅", "惘然")),
    ("悲", ("悲", "哀", "伤", "哭", "泪")),
    ("喜", ("喜", "乐", "欢", "笑")),
    ("思", ("思", "念", "忆", "恋")),
    ("怨", ("怨", "恨", "妒")),
    ("愤", ("愤", "怒", "慷慨", "激昂")),
    ("闲适", ("闲", "适", "悠然", "自得")),
    ("豪迈", ("豪", "壮", "雄", "志")),
)

SCENE_RULES = (
    ("夜", ("夜", "月", "灯", "梦")),
    ("春日", ("春", "花", "柳", "莺")),
    ("秋日", ("秋", "霜", "菊", "雁")),
    ("江上", ("江", "湖", "舟", "水")),
    ("山野", ("山", "林", "泉", "谷")),
    ("饮酒", ("酒", "樽", "觞", "宴")),
    ("楼台", ("楼", "台", "阁", "亭")),
    ("边塞", ("边", "塞", "关", "烽")),
)

CANONICAL_HEADWORDS = (
    "庄周梦蝶",
    "庄生梦蝶",
    "邯郸学步",
    "完璧归赵",
    "负荆请罪",
    "破釜沉舟",
    "卧薪尝胆",
    "四面楚歌",
    "草木皆兵",
    "投笔从戎",
    "闻鸡起舞",
    "高山流水",
    "东施效颦",
    "刻舟求剑",
    "守株待兔",
    "望梅止渴",
    "画龙点睛",
    "一鸣惊人",
    "三顾茅庐",
    "程门立雪",
    "指鹿为马",
    "杯弓蛇影",
    "掩耳盗铃",
    "亡羊补牢",
    "塞翁失马",
    "毛遂自荐",
    "纸上谈兵",
    "围魏救赵",
    "唇亡齿寒",
    "江郎才尽",
)
CANONICAL_PRIORITY = {
    headword: index for index, headword in enumerate(CANONICAL_HEADWORDS)
}


def _clean(value: Any) -> str:
    return str(value or "").strip()


def _citation(row: dict[str, Any], field: str) -> dict[str, str] | None:
    value = row.get(field)
    if not isinstance(value, dict):
        return None
    text = _clean(value.get("text"))
    book = _clean(value.get("book"))
    if not text or not book:
        return None
    if any(marker in book or marker in text for marker in MODERN_MARKERS):
        return None
    if not CITATION_TITLE.search(book) and not DYNASTY_PREFIX.match(book):
        return None
    return {"text": text, "book": book}


def _source_title(book: str) -> str:
    match = CITATION_TITLE.search(book)
    return match.group(1).strip() if match else book


def _dynasty(book: str) -> str | None:
    match = DYNASTY_PREFIX.match(book)
    return match.group(1) if match else None


def _author(book: str) -> str | None:
    dynasty = _dynasty(book)
    if not dynasty:
        return None
    remainder = book[len(dynasty) :].lstrip("·• ")
    match = re.match(r"([^《》]{1,20})《", remainder)
    if not match:
        return None
    return match.group(1).strip("·• ") or None


def _tags(
    rules: tuple[tuple[str, tuple[str, ...]], ...],
    text: str,
    fallback: str,
    *,
    limit: int = 4,
) -> list[str]:
    matches = [
        tag for tag, keywords in rules if any(keyword in text for keyword in keywords)
    ]
    return (matches or [fallback])[:limit]


def _record_score(row: dict[str, Any]) -> tuple[int, str]:
    source = _citation(row, "source")
    example = _citation(row, "example")
    if not FOUR_CJK.fullmatch(_clean(row.get("word"))) or not source or not example:
        return (-1, "")

    score = 10
    if _dynasty(source["book"]):
        score += 4
    if _dynasty(example["book"]):
        score += 4
    if "～" in example["text"] or "~" in example["text"]:
        score += 2
    if len(_clean(row.get("explanation"))) >= 16:
        score += 1
    stable_order = hashlib.sha1(_clean(row["word"]).encode("utf-8")).hexdigest()
    return (score, stable_order)


def _selection_key(row: dict[str, Any]) -> tuple[int, int, int, str]:
    word = _clean(row.get("word"))
    score, stable_order = _record_score(row)
    priority = CANONICAL_PRIORITY.get(word)
    return (
        0 if priority is not None else 1,
        priority if priority is not None else 0,
        -score,
        stable_order,
    )


def select_idiom_records(
    rows: list[dict[str, Any]],
    *,
    limit: int,
) -> list[dict[str, Any]]:
    if limit <= 0:
        raise ValueError("limit must be positive")

    unique: dict[str, dict[str, Any]] = {}
    for row in rows:
        word = _clean(row.get("word"))
        if not FOUR_CJK.fullmatch(word) or word in unique:
            continue
        if _record_score(row)[0] < 0:
            continue
        unique[word] = row

    ranked = sorted(unique.values(), key=_selection_key)
    return ranked[:limit]


def build_allusion_record(
    row: dict[str, Any],
    *,
    source_hash: str,
    data_version: str,
    verified_at: str,
) -> dict[str, Any]:
    word = _clean(row["word"])
    source = _citation(row, "source")
    example = _citation(row, "example")
    if not source or not example:
        raise ValueError(f"{word}: source and example citations are required")

    explanation = _clean(row.get("explanation"))
    if not explanation:
        raise ValueError(f"{word}: explanation is required")

    themes = _tags(THEME_RULES, explanation + word, "古典")
    emotions = _tags(EMOTION_RULES, explanation + word, "含蓄")
    scenes = _tags(SCENE_RULES, source["text"] + example["text"], "诗用")
    category = themes[0]
    display_example = example["text"].replace("～", word).replace("~", word)
    stable_id = hashlib.sha1(word.encode("utf-8")).hexdigest()[:12]
    author = _author(source["book"])
    dynasty = _dynasty(source["book"])
    origin = {
        "originalText": source["text"],
        "sourceTitle": _source_title(source["book"]),
        "sourceName": SOURCE_LABEL,
        "sourceUrl": SOURCE_URL,
        "sourceTier": "secondary",
        "sourceHash": source_hash,
        "verifiedAt": verified_at,
        "dataVersion": data_version,
    }
    if author:
        origin["author"] = author
    if dynasty:
        origin["dynasty"] = dynasty

    example_author = _author(example["book"])
    example_dynasty = _dynasty(example["book"])
    usage = {
        "text": display_example,
        "title": _source_title(example["book"]),
        "sourceName": f"{SOURCE_LABEL}（用例）",
        "sourceUrl": SOURCE_URL,
    }
    if example_author:
        usage["author"] = example_author
    if example_dynasty:
        usage["dynasty"] = example_dynasty

    return {
        "id": f"allusion-mapull-{stable_id}",
        "headword": word,
        "aliases": [],
        "category": category,
        "summary": explanation[:320],
        "literalMeaning": explanation[:180],
        "extendedMeaning": explanation[:320],
        "poeticUses": list(dict.fromkeys([category, *themes]))[:4],
        "themes": themes,
        "emotions": emotions,
        "scenes": scenes,
        "seasons": [tag for tag in scenes if tag in {"春日", "秋日"}],
        "figures": [author] if author else [],
        "origin": origin,
        "examples": [usage],
        "relatedIds": [],
        "confusableIds": [],
        "status": "verified",
        "creationMethod": "machine_extracted_verified",
        "verifiedAt": verified_at,
        "dataVersion": data_version,
    }


def build_allusion_records(
    rows: list[dict[str, Any]],
    *,
    limit: int,
    source_hash: str,
    data_version: str,
    verified_at: str,
) -> list[dict[str, Any]]:
    return [
        build_allusion_record(
            row,
            source_hash=source_hash,
            data_version=data_version,
            verified_at=verified_at,
        )
        for row in select_idiom_records(rows, limit=limit)
    ]


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Import fixed-source Chinese idioms into Zhuoju allusion records."
    )
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("data/curated/allusions.jsonl"),
    )
    parser.add_argument("--limit", type=int, default=360)
    parser.add_argument("--version", default="2026.11.22")
    parser.add_argument("--verified-at", default="2026-11-22T00:00:00Z")
    args = parser.parse_args()

    rows = json.loads(args.input.read_text(encoding="utf-8"))
    source_hash = hashlib.sha256(args.input.read_bytes()).hexdigest()
    records = build_allusion_records(
        rows,
        limit=args.limit,
        source_hash=source_hash,
        data_version=args.version,
        verified_at=args.verified_at,
    )
    errors = validate_allusions(records, strict=True)
    if errors:
        raise SystemExit("\n".join(errors))

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        "\n".join(
            json.dumps(record, ensure_ascii=False, sort_keys=True)
            for record in records
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(records)} verified allusion records to {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
