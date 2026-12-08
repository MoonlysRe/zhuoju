from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.services.poetry_catalog import (
    CatalogFormatError,
    decode_columnar_catalog,
    is_columnar_catalog,
)

LEGACY_FORMAT = "legacy-single-file"
SHARDED_FORMAT = "sharded-v1"
SUPPORTED_FORMATS = (LEGACY_FORMAT, SHARDED_FORMAT)

POETRY_KIND = "poetry"
ALLUSION_KIND = "allusions"

MANIFEST_ENV = "ZHUOJU_DATA_PACK_MANIFEST"

_VERSION_PATTERN = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]*")
_LEGACY_MATERIAL_FILE = "materials.json"


class MaterialCorpusError(RuntimeError):
    pass


@dataclass(frozen=True)
class MaterialPack:
    """Normalized view over a material manifest, whichever format it uses."""

    version: str
    format: str
    total_size: int
    poetry_path: str
    poetry_record_count: int | None
    allusion_path: str | None
    allusion_record_count: int


def _read_json(path: Path, label: str) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise MaterialCorpusError(f"{label} is unavailable") from error


def _checked_relative(value: Any, label: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise MaterialCorpusError(f"{label} is missing a path")
    candidate = Path(value)
    if candidate.is_absolute() or ".." in candidate.parts:
        raise MaterialCorpusError(f"{label} path must stay inside the pack")
    return candidate.as_posix()


def _record_count(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise MaterialCorpusError(f"{label} has an invalid record count")
    return value


def _total_size(manifest: dict[str, Any]) -> int:
    try:
        return int(manifest.get("totalSize", 0))
    except (TypeError, ValueError) as error:
        raise MaterialCorpusError("material manifest has an invalid size") from error


def _catalog(catalogs: list[Any], kind: str) -> dict[str, Any] | None:
    for catalog in catalogs:
        if isinstance(catalog, dict) and catalog.get("kind") == kind:
            return catalog
    return None


class MaterialCorpusRepository:
    """Single parsing layer for material packs.

    The pack manifest is the only contract: the legacy single-file manifest and
    the sharded manifest are both normalized into :class:`MaterialPack`, so
    callers never branch on the on-disk format themselves.
    """

    def __init__(self, manifest_path: Path) -> None:
        self.manifest_path = manifest_path

    def get_manifest(self) -> dict[str, Any]:
        payload = _read_json(self.manifest_path, "material manifest")
        if not isinstance(payload, dict):
            raise MaterialCorpusError("material manifest must be an object")
        version = payload.get("version")
        if not isinstance(version, str) or not _VERSION_PATTERN.fullmatch(version):
            raise MaterialCorpusError("material manifest is missing a version")
        return payload

    def get_pack(self) -> MaterialPack:
        manifest = self.get_manifest()
        version = str(manifest["version"])
        raw_format = manifest.get("format")
        if raw_format is None:
            raw_format = (
                LEGACY_FORMAT if isinstance(manifest.get("files"), list) else None
            )
        if raw_format not in SUPPORTED_FORMATS:
            raise MaterialCorpusError(
                f"material manifest format {raw_format!r} is not supported"
            )
        total_size = _total_size(manifest)
        if raw_format == SHARDED_FORMAT:
            return self._sharded_pack(manifest, version, total_size)
        return self._legacy_pack(manifest, version, total_size)

    def _legacy_pack(
        self,
        manifest: dict[str, Any],
        version: str,
        total_size: int,
    ) -> MaterialPack:
        files = manifest.get("files")
        if not isinstance(files, list):
            raise MaterialCorpusError("material manifest is missing files")
        if not any(
            isinstance(file, dict) and file.get("path") == _LEGACY_MATERIAL_FILE
            for file in files
        ):
            raise MaterialCorpusError(
                "material manifest is missing materials.json"
            )
        return MaterialPack(
            version=version,
            format=LEGACY_FORMAT,
            total_size=total_size,
            poetry_path=_checked_relative(
                f"{version}/{_LEGACY_MATERIAL_FILE}",
                "material content",
            ),
            # The legacy single-file manifest does not declare a record
            # count, so report "unknown" instead of claiming zero records.
            poetry_record_count=None,
            allusion_path=None,
            allusion_record_count=0,
        )

    def _sharded_pack(
        self,
        manifest: dict[str, Any],
        version: str,
        total_size: int,
    ) -> MaterialPack:
        catalogs = manifest.get("catalogs")
        if not isinstance(catalogs, list):
            raise MaterialCorpusError("material manifest is missing catalogs")
        poetry = _catalog(catalogs, POETRY_KIND)
        if poetry is None:
            raise MaterialCorpusError("material manifest is missing a poetry catalog")
        allusions = _catalog(catalogs, ALLUSION_KIND)
        return MaterialPack(
            version=version,
            format=SHARDED_FORMAT,
            total_size=total_size,
            poetry_path=_checked_relative(poetry.get("path"), "poetry catalog"),
            poetry_record_count=_record_count(
                poetry.get("recordCount"),
                "poetry catalog",
            ),
            allusion_path=(
                _checked_relative(allusions.get("path"), "allusion catalog")
                if allusions is not None
                else None
            ),
            allusion_record_count=(
                _record_count(allusions.get("recordCount"), "allusion catalog")
                if allusions is not None
                else 0
            ),
        )

    def _content_root(self, pack: MaterialPack) -> Path:
        """Directory that holds a pack's payload files.

        Sharded manifests publish their files under ``<manifest dir>/<version>/``
        (the web client requests ``/data-packs/<version>/<catalog path>``),
        while a legacy manifest already embeds the version in its poetry path.
        """

        base = self.manifest_path.parent
        return base / pack.version if pack.format == SHARDED_FORMAT else base

    def get_material_path(self) -> Path:
        pack = self.get_pack()
        return self._content_root(pack) / pack.poetry_path

    def get_allusion_path(self) -> Path | None:
        pack = self.get_pack()
        if pack.allusion_path is None:
            return None
        return self._content_root(pack) / pack.allusion_path

    def load_materials(self) -> list[dict[str, Any]]:
        path = self.get_material_path()
        payload = _read_json(path, "material content")
        if is_columnar_catalog(payload):
            try:
                return decode_columnar_catalog(payload).to_materials()
            except CatalogFormatError as error:
                raise MaterialCorpusError("material catalog is invalid") from error
        if isinstance(payload, dict):
            payload = payload.get("records")
        if not isinstance(payload, list) or not all(
            isinstance(item, dict) for item in payload
        ):
            raise MaterialCorpusError("material content must be an object array")
        return payload

    def public_summary(self) -> dict[str, Any]:
        pack = self.get_pack()
        if pack.format == SHARDED_FORMAT:
            reason = (
                "Bundled public-domain poetry corpus and verified secondary "
                "allusions are available; primary-source verification and "
                "PostgreSQL retrieval remain external."
            )
        else:
            reason = (
                "Bundled public-domain poetry corpus is available; "
                "verified allusion curation remains external."
            )
        return {
            "available": True,
            "status": "LOCAL_BETA",
            "version": pack.version,
            "format": pack.format,
            "totalSize": pack.total_size,
            "materialsPath": pack.poetry_path,
            "materialRecordCount": pack.poetry_record_count,
            "verifiedAllusionCount": pack.allusion_record_count,
            "reason": reason,
        }


@lru_cache(maxsize=1)
def get_default_material_corpus_repository() -> MaterialCorpusRepository:
    """Resolve the pack manifest from the environment or the bundled location.

    ``ZHUOJU_DATA_PACK_MANIFEST`` may be absolute or relative to the project
    root, which lets the tests and the e2e launcher point at a small fixture
    pack instead of the production manifest.
    """

    project_root = Path(__file__).resolve().parents[4]
    configured = os.getenv(MANIFEST_ENV, "").strip()
    if configured:
        manifest_path = Path(configured).expanduser()
        if not manifest_path.is_absolute():
            manifest_path = project_root / manifest_path
        return MaterialCorpusRepository(manifest_path)
    return MaterialCorpusRepository(
        project_root / "apps/web/public/data-packs/latest.json"
    )
