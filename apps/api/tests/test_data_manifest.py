from app.api.v1.router import data_manifest


def test_data_manifest_reports_the_bundled_local_poetry_pack() -> None:
    response = data_manifest()

    assert response.data["available"] is True
    assert response.data["version"] == "2026.11.21.2"
    assert response.data["verifiedAllusionCount"] == 0
    assert response.data["status"] == "LOCAL_BETA"
