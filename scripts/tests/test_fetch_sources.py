import hashlib
import zipfile
from pathlib import Path

import pytest

from scripts.fetch_sources import extract_werner_archive, validate_source_lock


def make_archive(path: Path, *, license_text: str = "MIT License\n") -> str:
    root = "Poetry-4cfe49c06858e00d15f84d192fe5294295f79689"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr(f"{root}/LICENSE", license_text)
        archive.writestr(
            f"{root}/先秦.csv",
            '"题目","朝代","作者","内容"\n"鹿鸣","先秦","佚名","呦呦鹿鸣。"\n',
        )
        archive.writestr(
            f"{root}/现代.csv",
            '"题目","朝代","作者","内容"\n"现代诗","现代","今人","不应进入。"\n',
        )
    return hashlib.sha256(path.read_bytes()).hexdigest()


def test_extracts_only_allowed_dynasty_csvs_after_hash_and_license_checks(
    tmp_path: Path,
) -> None:
    archive_path = tmp_path / "source.zip"
    archive_hash = make_archive(archive_path)
    output_dir = tmp_path / "werner"

    result = extract_werner_archive(
        archive_path,
        output_dir,
        expected_sha256=archive_hash,
    )

    assert [path.name for path in sorted(output_dir.glob("*.csv"))] == ["先秦.csv"]
    assert result["csvCount"] == 1
    assert result["sha256"] == archive_hash


def test_rejects_archive_with_wrong_hash(tmp_path: Path) -> None:
    archive_path = tmp_path / "source.zip"
    make_archive(archive_path)

    with pytest.raises(ValueError, match="SHA-256"):
        extract_werner_archive(
            archive_path,
            tmp_path / "werner",
            expected_sha256="0" * 64,
        )


def test_rejects_archive_without_mit_license(tmp_path: Path) -> None:
    archive_path = tmp_path / "source.zip"
    archive_hash = make_archive(archive_path, license_text="All rights reserved")

    with pytest.raises(ValueError, match="MIT"):
        extract_werner_archive(
            archive_path,
            tmp_path / "werner",
            expected_sha256=archive_hash,
        )


def test_fetched_source_requires_a_pinned_hash() -> None:
    payload = {
        "sources": [
            {
                "id": "source",
                "commit": "a" * 40,
                "license": "MIT",
                "archiveUrl": "https://example.org/source.zip",
                "use": "test",
                "sha256": None,
                "status": "fetched",
            }
        ]
    }

    assert any("SHA-256" in error for error in validate_source_lock(payload))
