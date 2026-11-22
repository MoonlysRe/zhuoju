from app.api.v1.router import data_manifest
from app.services.material_corpus import get_default_material_corpus_repository


def test_data_manifest_reports_the_bundled_material_pack() -> None:
    pack = get_default_material_corpus_repository().get_pack()

    response = data_manifest()

    assert response.data["available"] is True
    assert response.data["version"] == pack.version
    assert response.data["format"] == pack.format
    assert response.data["materialsPath"] == pack.poetry_path
    assert response.data["materialRecordCount"] == pack.poetry_record_count
    assert response.data["verifiedAllusionCount"] == pack.allusion_record_count
    assert response.data["status"] == "LOCAL_BETA"


def test_data_manifest_counts_the_bundled_records() -> None:
    response = data_manifest()

    assert response.data["materialRecordCount"] > 0
    assert response.data["verifiedAllusionCount"] > 0
