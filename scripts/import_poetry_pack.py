"""Import the bundled poetry pack into PostgreSQL for the search/similarity paths.

`scripts/import_postgres.py` imports one JSONL of poems at a time through the
ORM and targets curated fixtures. The bundled pack has 562k lines, so this
importer decodes the columnar catalog and bulk-inserts poems and lines in
batches with `ON CONFLICT DO NOTHING`.

Embeddings stay NULL on purpose: vector generation is still an open gap
(task 18), and the pg_trgm similarity path does not need it.

Usage:
    DATABASE_URL=postgresql+psycopg://zhuoju@127.0.0.1:5433/zhuoju_test \
        python scripts/import_poetry_pack.py --pack data/generated/sharded-pack
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from pathlib import Path
from typing import Any

if str(Path(__file__).resolve().parents[1]) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.db.models import Poem, PoemLine, SourceDataset
from sqlalchemy import create_engine, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert

from scripts.poetry_catalog import decode_poetry_catalog

PROJECT_ROOT = Path(__file__).resolve().parents[1]
LOCK_FILE = PROJECT_ROOT / "data" / "sources.lock.json"
ALLOWED_LINE_LENGTHS = (5, 7)


def load_lock() -> dict[str, dict[str, Any]]:
    if not LOCK_FILE.is_file():
        return {}
    payload = json.loads(LOCK_FILE.read_text(encoding="utf-8"))
    return {
        str(source["repository"]): source
        for source in payload.get("sources", [])
        if isinstance(source, dict) and isinstance(source.get("repository"), str)
    }


def catalog_path(pack_dir: Path) -> Path:
    manifest = json.loads((pack_dir / "manifest.json").read_text(encoding="utf-8"))
    for catalog in manifest.get("catalogs", []):
        if isinstance(catalog, dict) and catalog.get("kind") == "poetry":
            return pack_dir / str(catalog["path"])
    raise SystemExit("pack manifest has no poetry catalog")


def slug(value: str, fallback: str = "unknown") -> str:
    cleaned = "".join(
        f"{character}" if character.isalnum() else "-" for character in value.lower()
    )
    parts = [part for part in cleaned.split("-") if part]
    return ("-".join(parts) or fallback)[:64]


def poem_key(title: str, author: str, dynasty: str, source_url: str) -> str:
    raw = f"{title}\0{author}\0{dynasty}\0{source_url}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:32]


def group_records(
    records: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    datasets: dict[str, dict[str, Any]] = {}
    poems: dict[str, dict[str, Any]] = {}
    texts: dict[str, list[str]] = {}
    lock = load_lock()

    for record in records:
        text = str(record["lineText"]).strip()
        if len(text) not in ALLOWED_LINE_LENGTHS:
            continue

        source_name = str(record.get("sourceName") or "unknown")
        repository, _, short_commit = source_name.partition("@")
        dataset_id = slug(f"{repository}-{short_commit}" if short_commit else repository)
        locked = lock.get(repository, {})
        if dataset_id not in datasets:
            commit = str(locked.get("commit") or short_commit or "")
            datasets[dataset_id] = {
                "id": dataset_id,
                "repository": repository[:255],
                "commit_sha": (commit or hashlib.sha1(dataset_id.encode()).hexdigest())[
                    :40
                ],
                "license": str(locked.get("license") or "MIT")[:64],
                "source_url": str(
                    locked.get("archiveUrl") or record.get("sourceUrl") or ""
                )
                or "https://example.invalid",
                "data_version": str(record.get("dataVersion") or "unknown")[:64],
                "status": "fixed",
            }

        identifier = poem_key(
            str(record["title"]),
            str(record.get("author", "")),
            str(record["dynasty"]),
            str(record.get("sourceUrl", "")),
        )
        if identifier not in poems:
            poems[identifier] = {
                "id": identifier,
                "source_dataset_id": dataset_id,
                "title": str(record["title"])[:512],
                "author": str(record.get("author", ""))[:255],
                "dynasty": str(record["dynasty"])[:64],
                "source_url": str(record.get("sourceUrl", ""))
                or "https://example.invalid",
                "data_version": str(record.get("dataVersion") or "unknown")[:64],
            }
            texts[identifier] = []

        unique = texts[identifier]
        if text not in unique:
            unique.append(text)

    lines: list[dict[str, Any]] = []
    for identifier, poem_texts in texts.items():
        for index, text in enumerate(poem_texts):
            lines.append(
                {
                    "id": f"{identifier}:{index}",
                    "poem_id": identifier,
                    "line_index": index,
                    "line_text": text,
                    "line_length": len(text),
                }
            )
    return list(datasets.values()), list(poems.values()), lines


def insert_batches(connection: Any, table: Any, rows: list[dict[str, Any]], size: int) -> int:
    inserted = 0
    for start in range(0, len(rows), size):
        chunk = rows[start : start + size]
        statement = pg_insert(table).values(chunk)
        inserted += connection.execute(
            statement.on_conflict_do_nothing(index_elements=["id"])
        ).rowcount
    return inserted


def import_pack(pack_dir: Path, database_url: str, batch_size: int) -> dict[str, int]:
    payload = json.loads(catalog_path(pack_dir).read_text(encoding="utf-8"))
    datasets, poems, lines = group_records(decode_poetry_catalog(payload))
    print(
        f"prepared datasets={len(datasets)} poems={len(poems)} lines={len(lines)}",
        flush=True,
    )

    engine = create_engine(database_url, pool_pre_ping=True)
    started = time.monotonic()
    with engine.begin() as connection:
        inserted_datasets = insert_batches(
            connection, SourceDataset.__table__, datasets, batch_size
        )
        inserted_poems = insert_batches(connection, Poem.__table__, poems, batch_size)
        inserted_lines = insert_batches(connection, PoemLine.__table__, lines, batch_size)

    elapsed = time.monotonic() - started
    with engine.connect() as connection:
        totals = {
            "datasets": connection.execute(
                select(func.count()).select_from(SourceDataset)
            ).scalar_one(),
            "poems": connection.execute(select(func.count()).select_from(Poem)).scalar_one(),
            "lines": connection.execute(
                select(func.count()).select_from(PoemLine)
            ).scalar_one(),
        }

    print(
        f"inserted datasets={inserted_datasets} poems={inserted_poems} "
        f"lines={inserted_lines} in {elapsed:.1f}s"
    )
    print(
        "table totals "
        + " ".join(f"{name}={count}" for name, count in totals.items())
    )
    return totals


def main() -> int:
    parser = argparse.ArgumentParser(description="Import the poetry pack into PostgreSQL.")
    parser.add_argument("--pack", type=Path, default=Path("data/generated/sharded-pack"))
    parser.add_argument("--database-url", default=os.getenv("DATABASE_URL", ""))
    parser.add_argument("--batch-size", type=int, default=2000)
    arguments = parser.parse_args()

    if not arguments.database_url:
        raise SystemExit("DATABASE_URL is not configured.")
    import_pack(arguments.pack.resolve(), arguments.database_url, arguments.batch_size)
    return 0


if __name__ == "__main__":
    sys.exit(main())
