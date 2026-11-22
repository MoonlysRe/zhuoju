from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any


class MaterialCorpusError(RuntimeError):
    pass


class MaterialCorpusRepository:
    def __init__(self, manifest_path: Path) -> None:
        self.manifest_path = manifest_path

    def get_manifest(self) -> dict[str, Any]:
        try:
            payload = json.loads(self.manifest_path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as error:
            raise MaterialCorpusError("material manifest is unavailable") from error
        if not isinstance(payload, dict):
            raise MaterialCorpusError("material manifest must be an object")
        version = payload.get("version")
        files = payload.get("files")
        if (
            not isinstance(version, str)
            or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", version)
        ):
            raise MaterialCorpusError("material manifest is missing a version")
        if not isinstance(files, list):
            raise MaterialCorpusError("material manifest is missing files")
        material_files = [
            file
            for file in files
            if isinstance(file, dict) and file.get("path") == "materials.json"
        ]
        if not material_files:
            raise MaterialCorpusError("material manifest is missing materials.json")
        return payload

    def get_material_path(self) -> Path:
        manifest = self.get_manifest()
        return self.manifest_path.parent / str(manifest["version"]) / "materials.json"

    def load_materials(self) -> list[dict[str, Any]]:
        path = self.get_material_path()
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as error:
            raise MaterialCorpusError("material content is unavailable") from error
        if not isinstance(payload, list) or not all(
            isinstance(item, dict) for item in payload
        ):
            raise MaterialCorpusError("material content must be an object array")
        return payload

    def public_summary(self) -> dict[str, Any]:
        manifest = self.get_manifest()
        try:
            total_size = int(manifest.get("totalSize", 0))
        except (TypeError, ValueError) as error:
            raise MaterialCorpusError("material manifest has an invalid size") from error
        return {
            "available": True,
            "status": "LOCAL_BETA",
            "version": str(manifest["version"]),
            "totalSize": total_size,
            "materialsPath": "materials.json",
            "verifiedAllusionCount": 0,
            "reason": (
                "Bundled public-domain poetry corpus is available; "
                "verified allusion curation remains external."
            ),
        }


@lru_cache(maxsize=1)
def get_default_material_corpus_repository() -> MaterialCorpusRepository:
    project_root = Path(__file__).resolve().parents[4]
    return MaterialCorpusRepository(
        project_root / "apps/web/public/data-packs/latest.json"
    )
