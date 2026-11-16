from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

from app.db.session import get_engine
from app.services.import_service import ImportService
from sqlalchemy.orm import Session


def main() -> int:
    parser = argparse.ArgumentParser(description="Import curated corpus into PostgreSQL.")
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--source-id", required=True)
    parser.add_argument("--version", required=True)
    args = parser.parse_args()

    if not os.getenv("DATABASE_URL"):
        raise RuntimeError("DATABASE_URL is not configured.")

    records = [
        json.loads(line)
        for line in args.input.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    engine = get_engine()
    with Session(engine) as session:
        imported = ImportService().import_records(
            session,
            records,
            source_dataset_id=args.source_id,
            data_version=args.version,
        )
    print(f"Imported {imported} poems.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
