import json
from pathlib import Path

from fastapi import APIRouter

from app.api.v1.brief import router as brief_router
from app.api.v1.candidates import router as candidates_router
from app.api.v1.config import router as config_router
from app.api.v1.critique import router as critique_router
from app.api.v1.drafts import router as drafts_router
from app.api.v1.events import router as events_router
from app.api.v1.evidence import router as evidence_router
from app.api.v1.search import router as search_router
from app.api.v1.similarity import router as similarity_router
from app.schemas.common import ApiSuccess

router = APIRouter(prefix="/v1")
router.include_router(brief_router)
router.include_router(config_router)
router.include_router(candidates_router)
router.include_router(drafts_router)
router.include_router(critique_router)
router.include_router(events_router)
router.include_router(search_router)
router.include_router(evidence_router)
router.include_router(similarity_router)


@router.get("/data/manifest", response_model=ApiSuccess[dict[str, object]])
def data_manifest() -> ApiSuccess[dict[str, object]]:
    project_root = Path(__file__).resolve().parents[5]
    manifest_path = project_root / "apps/web/public/data-packs/latest.json"
    if manifest_path.is_file():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            material_file = next(
                file
                for file in manifest["files"]
                if file.get("path") == "materials.json"
            )
            return ApiSuccess(
                data={
                    "available": True,
                    "status": "LOCAL_BETA",
                    "version": str(manifest["version"]),
                    "totalSize": int(manifest.get("totalSize", 0)),
                    "materialsPath": str(material_file["path"]),
                    "verifiedAllusionCount": 0,
                    "reason": (
                        "Bundled public-domain poetry corpus is available; "
                        "verified allusion curation remains external."
                    ),
                }
            )
        except (KeyError, OSError, StopIteration, TypeError, ValueError):
            pass
    return ApiSuccess(
        data={
            "available": False,
            "status": "BLOCKED_EXTERNAL",
            "reason": "Formal corpus and 300 verified allusion records are not available.",
        }
    )
