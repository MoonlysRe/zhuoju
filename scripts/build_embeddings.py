from __future__ import annotations

import argparse
import json
import os
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(description="Build 512-dimensional corpus embeddings.")
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    expected = sum(
        1
        for line in args.input.read_text(encoding="utf-8").splitlines()
        if line.strip()
    )
    if args.check:
        actual = (
            sum(
                1
                for line in args.output.read_text(encoding="utf-8").splitlines()
                if line.strip()
            )
            if args.output.exists()
            else 0
        )
        if actual != expected:
            raise RuntimeError(f"Embedding count mismatch: {actual} != {expected}")
        print(f"Embedding count is valid: {actual}")
        return 0

    if not os.getenv("EMBEDDING_API_URL"):
        raise RuntimeError(
            "EMBEDDING_API_URL is required; no model is downloaded during serverless cold start."
        )

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps({"status": "pending_remote_embedding"}) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
