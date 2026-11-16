from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
from typing import Any


def load_corpus(path: Path) -> list[dict[str, Any]]:
    return [
        json.loads(line)
        for line in path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]


def generate_candidates(corpus: list[dict[str, Any]]) -> list[dict[str, Any]]:
    candidates: list[dict[str, Any]] = []
    for poem in corpus:
        for line_index, line in enumerate(poem.get("lines", [])):
            candidate_text = str(line).strip()
            if not candidate_text:
                continue
            identity = f"{poem['id']}:{line_index}:{candidate_text}"
            candidates.append(
                {
                    "id": f"candidate-{hashlib.sha256(identity.encode()).hexdigest()[:20]}",
                    "candidateText": candidate_text,
                    "sourceName": poem["sourceName"],
                    "sourcePoemId": poem["id"],
                    "sourceLineIndex": line_index,
                    "sourceTier": "ai_association",
                    "verificationState": "unverified",
                    "note": "Candidate only; not valid for the formal allusion library.",
                }
            )
    return sorted(candidates, key=lambda item: item["id"])


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate unverified allusion candidates.")
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    candidates = generate_candidates(load_corpus(args.input))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        "\n".join(json.dumps(item, ensure_ascii=False, sort_keys=True) for item in candidates)
        + ("\n" if candidates else ""),
        encoding="utf-8",
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
