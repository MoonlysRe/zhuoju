from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from opencc import OpenCC

if __package__ in {None, ""}:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.build_corpus import normalize_poetry_rows

SOURCE_ID = "palemoky-chinese-poetry"
REPOSITORY = "palemoky/chinese-poetry"
COMMIT = "a905560ff0655b5464debd688d3830722cf080d1"
LICENSE = "MIT"
SOURCE_NAME = f"{REPOSITORY}@{COMMIT[:12]}"
SOURCE_URL = f"https://github.com/{REPOSITORY}/tree/{COMMIT}"
TREE_URL = (
    f"https://api.github.com/repos/{REPOSITORY}/git/trees/{COMMIT}?recursive=1"
)
RAW_BASE = f"https://raw.githubusercontent.com/{REPOSITORY}/{COMMIT}/"
MAX_DOWNLOAD_BYTES = 20 * 1024 * 1024
POEM_FILE_PATTERN = re.compile(r"^全唐诗/poet\.(tang|song)\.(\d+)\.json$")
LINE_SPLIT_PATTERN = re.compile(r"[，。！？；：、,.!?;:\s]+")
SIMPLIFIED = OpenCC("t2s")


def sample_evenly(items: list[dict[str, Any]], count: int) -> list[dict[str, Any]]:
    if count <= 0 or not items:
        return []
    if len(items) <= count:
        return list(items)
    return [
        items[round(index * (len(items) - 1) / (count - 1))]
        for index in range(count)
    ]


def limit_materials_evenly(
    materials: list[dict[str, Any]], maximum: int
) -> list[dict[str, Any]]:
    if maximum <= 0:
        return list(materials)
    if len(materials) <= maximum:
        return list(materials)
    return sample_evenly(materials, maximum)


def load_werner_materials(
    paths: list[Path],
    *,
    data_version: str,
    maximum: int = 0,
) -> list[dict[str, Any]]:
    converter = OpenCC("t2s")
    materials: list[dict[str, Any]] = []
    seen: set[tuple[str, str, str, str]] = set()
    for path in sorted(paths):
        with path.open("r", encoding="utf-8-sig", newline="") as handle:
            rows = [dict(row) for row in csv.DictReader(handle)]
        for work in normalize_poetry_rows(rows, data_version=data_version):
            for line_index, line_text in enumerate(work["lines"]):
                if len(line_text) not in {5, 7}:
                    continue
                identity = (
                    work["id"],
                    str(line_index),
                    line_text,
                    work["dynasty"],
                )
                if identity in seen:
                    continue
                seen.add(identity)
                materials.append(
                    {
                        "id": f"{work['id']}:{line_index}",
                        "lineText": line_text,
                        "searchText": converter.convert(line_text),
                        "searchTitle": converter.convert(work["title"]),
                        "searchAuthor": converter.convert(work["author"]),
                        "title": work["title"],
                        "author": work["author"],
                        "dynasty": work["dynasty"],
                        "lineLength": len(line_text),
                        "sourceName": work["sourceName"],
                        "sourceTier": "secondary",
                        "sourceUrl": work.get("sourceUrl", ""),
                        "dataVersion": data_version,
                    }
                )
        if maximum > 0 and len(materials) > maximum:
            materials = limit_materials_evenly(
                sorted(
                    materials,
                    key=lambda item: (
                        item["dynasty"],
                        item["author"],
                        item["title"],
                        item["id"],
                    ),
                ),
                maximum,
            )
    return materials


def load_curated_materials(
    path: Path,
    *,
    data_version: str,
) -> list[dict[str, Any]]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, list):
        raise TypeError("curated poetry records must be a JSON array")

    converter = OpenCC("t2s")
    materials: list[dict[str, Any]] = []
    for record in payload:
        if not isinstance(record, dict):
            continue
        dynasty = str(record.get("dynasty") or "").strip()
        title = str(record.get("title") or "").strip()
        author = str(record.get("author") or "").strip()
        source_name = str(record.get("sourceName") or "").strip()
        source_url = str(record.get("sourceUrl") or "").strip()
        if not dynasty or not title or not author or not source_name:
            continue
        materials.extend(
            extract_materials(
                [record],
                dynasty=dynasty,
                source_name=source_name,
                source_url=source_url,
                data_version=data_version,
                converter=converter,
            )
        )
    return materials


def merge_preferred_materials(
    preferred: list[dict[str, Any]],
    fallback: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    def identity(item: dict[str, Any]) -> tuple[str, str, str, str]:
        return (
            SIMPLIFIED.convert(
                str(item.get("searchText") or item.get("lineText") or "")
            ),
            SIMPLIFIED.convert(
                str(item.get("searchTitle") or item.get("title") or "")
            ),
            SIMPLIFIED.convert(
                str(item.get("searchAuthor") or item.get("author") or "")
            ),
            SIMPLIFIED.convert(str(item.get("dynasty") or "")),
        )

    merged: list[dict[str, Any]] = []
    seen: set[tuple[str, str, str, str]] = set()
    for item in [*preferred, *fallback]:
        key = identity(item)
        if key in seen:
            continue
        seen.add(key)
        merged.append(item)
    return merged


def select_source_files(
    tree: list[dict[str, Any]],
    *,
    tang_count: int = 12,
    song_count: int = 18,
) -> list[dict[str, Any]]:
    grouped: dict[str, list[tuple[int, dict[str, Any]]]] = {
        "tang": [],
        "song": [],
    }
    for item in tree:
        if not isinstance(item, dict) or item.get("type") != "blob":
            continue
        match = POEM_FILE_PATTERN.fullmatch(str(item.get("path", "")))
        if not match:
            continue
        dynasty, index = match.groups()
        grouped[dynasty].append((int(index), item))

    selected: list[dict[str, Any]] = []
    for dynasty, count in (("tang", tang_count), ("song", song_count)):
        ordered = [
            item for _, item in sorted(grouped[dynasty], key=lambda pair: pair[0])
        ]
        selected.extend(sample_evenly(ordered, count))
    return selected


def clean_line(value: str) -> str:
    return "".join(character for character in value if not character.isspace())


def extract_materials(
    records: list[dict[str, Any]],
    *,
    dynasty: str,
    source_name: str,
    source_url: str,
    data_version: str,
    converter: OpenCC | None = None,
) -> list[dict[str, Any]]:
    traditional_to_simplified = converter or OpenCC("t2s")
    materials: list[dict[str, Any]] = []
    seen: set[tuple[str, str, str, str]] = set()

    for poem_index, record in enumerate(records):
        title = str(record.get("title", "")).strip()
        author = str(record.get("author", "")).strip()
        paragraphs = record.get("paragraphs", [])
        if not title or not isinstance(paragraphs, list):
            continue
        poem_id = str(record.get("id", "")).strip() or hashlib.sha256(
            f"{title}\x1f{author}\x1f{poem_index}".encode()
        ).hexdigest()[:24]

        for paragraph_index, paragraph in enumerate(paragraphs):
            for clause_index, raw_clause in enumerate(
                LINE_SPLIT_PATTERN.split(str(paragraph))
            ):
                line_text = clean_line(raw_clause.strip())
                if len(line_text) not in {5, 7}:
                    continue
                identity = (line_text, title, author, dynasty)
                if identity in seen:
                    continue
                seen.add(identity)
                search_text = traditional_to_simplified.convert(line_text)
                materials.append(
                    {
                        "id": f"{poem_id}:{paragraph_index}:{clause_index}",
                        "lineText": line_text,
                        "searchText": search_text,
                        "searchTitle": traditional_to_simplified.convert(title),
                        "searchAuthor": traditional_to_simplified.convert(author),
                        "title": title,
                        "author": author,
                        "dynasty": dynasty,
                        "lineLength": len(line_text),
                        "sourceName": source_name,
                        "sourceTier": "secondary",
                        "sourceUrl": source_url,
                        "dataVersion": data_version,
                    }
                )
    return materials


def fetch_json(url: str) -> Any:
    request = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "Zhuoju-Local-Library",
        },
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def fetch_bytes(url: str) -> bytes:
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "Zhuoju-Local-Library"},
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        return response.read()


def download_selected_sources(
    selected: list[dict[str, Any]],
    *,
    raw_dir: Path,
    manifest_path: Path,
    data_version: str,
) -> list[dict[str, Any]]:
    def download_one(item: dict[str, Any]) -> dict[str, Any]:
        relative_path = str(item["path"])
        url = RAW_BASE + urllib.parse.quote(relative_path)
        destination = raw_dir / Path(*relative_path.split("/"))
        if destination.is_file() and destination.stat().st_size == int(item["size"]):
            payload = destination.read_bytes()
        else:
            payload = fetch_bytes(url)
        if len(payload) != int(item["size"]):
            raise ValueError(f"source size mismatch: {relative_path}")
        git_blob_sha = hashlib.sha1(
            f"blob {len(payload)}\0".encode("ascii") + payload
        ).hexdigest()
        if git_blob_sha != str(item["sha"]):
            raise ValueError(f"source Git blob mismatch: {relative_path}")
        destination.parent.mkdir(parents=True, exist_ok=True)
        if not destination.is_file():
            destination.write_bytes(payload)
        return {
            "path": relative_path,
            "size": len(payload),
            "gitBlobSha": git_blob_sha,
            "sha256": hashlib.sha256(payload).hexdigest(),
            "localPath": destination.as_posix(),
            "sourceUrl": url,
        }

    with ThreadPoolExecutor(max_workers=6) as executor:
        downloaded = list(executor.map(download_one, selected))
    total_bytes = sum(int(item["size"]) for item in downloaded)
    if total_bytes > MAX_DOWNLOAD_BYTES:
        raise ValueError(
            f"selected source bytes exceed {MAX_DOWNLOAD_BYTES} bytes"
        )

    manifest = {
        "sourceId": SOURCE_ID,
        "repository": REPOSITORY,
        "commit": COMMIT,
        "license": LICENSE,
        "dataVersion": data_version,
        "totalBytes": total_bytes,
        "files": downloaded,
    }
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    return downloaded


def build_from_raw_files(
    files: list[dict[str, Any]],
    *,
    project_root: Path,
    data_version: str,
    max_materials: int = 90_000,
) -> list[dict[str, Any]]:
    converter = OpenCC("t2s")
    materials: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for item in files:
        match = POEM_FILE_PATTERN.fullmatch(str(item["path"]))
        if not match:
            continue
        dynasty_key = match.group(1)
        dynasty = "唐" if dynasty_key == "tang" else "宋"
        local_path = project_root / Path(str(item["localPath"]))
        records = json.loads(local_path.read_text(encoding="utf-8"))
        extracted = extract_materials(
            records,
            dynasty=dynasty,
            source_name=SOURCE_NAME,
            source_url=str(item.get("sourceUrl", SOURCE_URL)),
            data_version=data_version,
            converter=converter,
        )
        for material in extracted:
            if material["id"] in seen_ids:
                material["id"] = hashlib.sha256(
                    json.dumps(material, ensure_ascii=False, sort_keys=True).encode(
                        "utf-8"
                    )
                ).hexdigest()[:24]
            if material["id"] in seen_ids:
                continue
            seen_ids.add(material["id"])
            materials.append(material)
    ordered = sorted(
        materials,
        key=lambda item: (
            item["dynasty"],
            item["author"],
            item["title"],
            item["id"],
        ),
    )
    return limit_materials_evenly(ordered, max_materials)


def write_materials(materials: list[dict[str, Any]], output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(materials, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Build Zhuoju's local poetry material pack."
    )
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--tang-count", type=int, default=12)
    parser.add_argument("--song-count", type=int, default=18)
    parser.add_argument("--version", default="2026.11.21")
    parser.add_argument("--max-materials", type=int, default=0)
    parser.add_argument("--werner-max-materials", type=int, default=300_000)
    parser.add_argument(
        "--werner-dir",
        type=Path,
        default=Path("data/raw/werneror-poetry"),
    )
    parser.add_argument("--root", type=Path, default=Path.cwd())
    args = parser.parse_args()

    root = args.root.resolve()
    manifest_path = root / "data/manifests/poetry-source-manifest.json"
    raw_dir = root / "data/raw/chinese-poetry"

    if args.download or not manifest_path.exists():
        tree_payload = fetch_json(TREE_URL)
        selected = select_source_files(
            tree_payload["tree"],
            tang_count=args.tang_count,
            song_count=args.song_count,
        )
        files = download_selected_sources(
            selected,
            raw_dir=raw_dir,
            manifest_path=manifest_path,
            data_version=args.version,
        )
    else:
        files = json.loads(manifest_path.read_text(encoding="utf-8"))["files"]

    materials = build_from_raw_files(
        files,
        project_root=root,
        data_version=args.version,
        max_materials=args.max_materials,
    )
    werner_dir = root / args.werner_dir
    if werner_dir.is_dir():
        werner_materials = load_werner_materials(
            list(werner_dir.glob("*.csv")),
            data_version=args.version,
            maximum=args.werner_max_materials,
        )
        materials = merge_preferred_materials(werner_materials, materials)
    curated_path = root / "data/curated/core-poems.json"
    if curated_path.is_file():
        materials = merge_preferred_materials(
            load_curated_materials(
                curated_path,
                data_version=args.version,
            ),
            materials,
        )
    output_path = root / "data/generated/pack/materials.json"
    write_materials(materials, output_path)
    print(
        json.dumps(
            {
                "materials": len(materials),
                "sourceFiles": len(files),
                "output": output_path.as_posix(),
                "bytes": output_path.stat().st_size,
            },
            ensure_ascii=False,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
