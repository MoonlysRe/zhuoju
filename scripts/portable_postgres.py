"""Local PostgreSQL 16 + pgvector for evidence runs, without admin rights.

This machine has no Docker and no database service, so the PostgreSQL
integration tests could never run. Conda-forge publishes relocatable win-64
packages; this script downloads them into a private prefix, initialises a
cluster under %LOCALAPPDATA%\\Temp and exposes the commands needed to run
`apps/api/tests/integration`.

It is developer tooling for evidence collection, not part of the product and
not used by the beta launcher. Production keeps using a managed instance.

Usage:
    python scripts/portable_postgres.py setup     # download, extract, initdb
    python scripts/portable_postgres.py start
    python scripts/portable_postgres.py status
    python scripts/portable_postgres.py stop

Then:
    set DATABASE_URL=postgresql+psycopg://zhuoju@127.0.0.1:5433/zhuoju_test
    set TEST_DATABASE_URL=%DATABASE_URL%
    python -m pytest apps/api/tests/integration -q
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

DEFAULT_PORT = 5433
DATABASE_NAME = "zhuoju_test"
DATABASE_USER = "zhuoju"
TAR = Path("C:/Windows/System32/tar.exe")

# pgvector 0.8.6 is built against libpq 16.x, so the server must stay on 16.
PACKAGES = [
    ("postgresql", "16.16"),
    ("libpq", "16.16"),
    ("openssl", "3."),
    ("krb5", "1.22"),
    ("libxml2", "2.15"),
    ("libxml2-16", "2.15"),
    ("libzlib", "1.3"),
    ("libiconv", "1."),
    ("vc14_runtime", "14."),
    ("ucrt", "10."),
    ("pgvector", "0.8.6"),
]


def default_prefix() -> Path:
    base = os.environ.get("LOCALAPPDATA") or str(Path.home())
    return Path(base) / "Temp" / "zj-pg"


def default_data() -> Path:
    base = os.environ.get("LOCALAPPDATA") or str(Path.home())
    return Path(base) / "Temp" / "zj-pgdata"


def binary(prefix: Path, name: str) -> Path:
    return prefix / "Library" / "bin" / f"{name}.exe"


def require_ascii(path: Path, label: str) -> None:
    try:
        str(path).encode("ascii")
    except UnicodeEncodeError as error:
        raise SystemExit(
            f"{label} must be an ASCII path: {path}\n"
            "initdb fails on a non-ASCII path with a UTF-8 byte error."
        ) from error


def api(package: str) -> dict:
    url = f"https://api.anaconda.org/package/conda-forge/{package}"
    with urllib.request.urlopen(url, timeout=60) as response:
        return json.load(response)


def pick(package: str, version_prefix: str) -> dict:
    candidates = [
        entry
        for entry in api(package)["files"]
        if "win-64" in entry["basename"] and entry["version"].startswith(version_prefix)
    ]
    if not candidates:
        raise SystemExit(f"no win-64 build for {package} {version_prefix}")
    candidates.sort(key=lambda entry: entry.get("upload_time", ""))
    return candidates[-1]


def download(entry: dict, cache: Path) -> Path:
    cache.mkdir(parents=True, exist_ok=True)
    target = cache / Path(entry["basename"]).name
    if target.is_file() and target.stat().st_size == entry["size"]:
        return target
    url = f"https://conda.anaconda.org/conda-forge/{entry['basename']}"
    print(f"  {target.name} ({entry['size'] / 1e6:.1f} MB)", flush=True)
    with urllib.request.urlopen(url, timeout=1800) as response, target.open("wb") as handle:
        while True:
            chunk = response.read(1 << 20)
            if not chunk:
                break
            handle.write(chunk)
    return target


def extract(package: Path, prefix: Path) -> None:
    prefix.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(package) as archive:
        inner = [name for name in archive.namelist() if name.startswith("pkg-")]
        for name in inner:
            extracted = package.parent / name
            if not extracted.is_file():
                archive.extract(name, package.parent)
            subprocess.run([str(TAR), "-xf", str(extracted), "-C", str(prefix)], check=True)


def run(
    command: list[str], check: bool = True, **kwargs: object
) -> subprocess.CompletedProcess:
    return subprocess.run(command, check=check, **kwargs)  # type: ignore[call-overload]


def setup(prefix: Path, data: Path, icu_locale: str | None = None) -> int:
    require_ascii(prefix, "prefix")
    require_ascii(data, "data directory")
    cache = prefix.parent / "zj-pg-cache"
    for package, version in PACKAGES:
        entry = pick(package, version)
        print(f"{package}: {entry['basename']}", flush=True)
        extract(download(entry, cache), prefix)
    if not (data / "PG_VERSION").is_file():
        environment = {**os.environ, "LC_ALL": "C", "LANG": "C"}
        locale_flags = ["--no-locale"]
        if icu_locale:
            # pg_trgm needs a locale that recognises CJK as alphabetic. The
            # conda-forge Windows build has no ICU, so this only works on an
            # ICU-capable PostgreSQL (official installer or pgvector image).
            locale_flags = [
                "--locale-provider=icu",
                f"--icu-locale={icu_locale}",
                "--locale=C",
            ]
        completed = subprocess.run(
            [
                str(binary(prefix, "initdb")),
                "-D",
                str(data),
                "-U",
                DATABASE_USER,
                "-A",
                "trust",
                "-E",
                "UTF8",
                *locale_flags,
            ],
            env=environment,
            capture_output=True,
            text=True,
            check=False,
        )
        if completed.returncode != 0:
            message = (completed.stderr or "") + (completed.stdout or "")
            if "ICU is not supported" in message:
                raise SystemExit(
                    "This PostgreSQL build has no ICU. Chinese trigram matching "
                    "needs an ICU-capable build (official Windows installer or "
                    "the pgvector/pgvector image)."
                )
            raise SystemExit(f"initdb failed:\n{message}")
    print(f"prefix: {prefix}\ndata:   {data}")
    return start(prefix, data, DEFAULT_PORT)


def start(prefix: Path, data: Path, port: int) -> int:
    log = data.parent / "zj-pg.log"
    run(
        [
            str(binary(prefix, "pg_ctl")),
            "-D",
            str(data),
            "-l",
            str(log),
            "-o",
            f"-p {port} -c listen_addresses=127.0.0.1",
            "-w",
            "start",
        ]
    )
    run(
        [
            str(binary(prefix, "createdb")),
            "-h",
            "127.0.0.1",
            "-p",
            str(port),
            "-U",
            DATABASE_USER,
            "-w",
            DATABASE_NAME,
        ],
        check=False,
    )
    run(
        [
            str(binary(prefix, "psql")),
            "-h",
            "127.0.0.1",
            "-p",
            str(port),
            "-U",
            DATABASE_USER,
            "-w",
            "-d",
            DATABASE_NAME,
            "-c",
            (
                "CREATE EXTENSION IF NOT EXISTS pg_trgm;"
                " CREATE EXTENSION IF NOT EXISTS vector;"
            ),
        ]
    )
    print(
        "DATABASE_URL=postgresql+psycopg://"
        f"{DATABASE_USER}@127.0.0.1:{port}/{DATABASE_NAME}"
    )
    return 0


def stop(prefix: Path, data: Path) -> int:
    run([str(binary(prefix, "pg_ctl")), "-D", str(data), "-m", "fast", "stop"])
    return 0


def status(prefix: Path, data: Path) -> int:
    completed = subprocess.run(
        [str(binary(prefix, "pg_ctl")), "-D", str(data), "status"],
        check=False,
        capture_output=True,
        text=True,
    )
    print(completed.stdout.strip() or completed.stderr.strip())
    return completed.returncode


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["setup", "start", "stop", "status"])
    parser.add_argument("--prefix", type=Path, default=default_prefix())
    parser.add_argument("--data", type=Path, default=default_data())
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument(
        "--icu-locale",
        default=None,
        help="Initialize with ICU, e.g. zh-CN, for CJK trigram matching.",
    )
    arguments = parser.parse_args()

    if arguments.action == "setup":
        return setup(arguments.prefix, arguments.data, arguments.icu_locale)
    if arguments.action == "start":
        return start(arguments.prefix, arguments.data, arguments.port)
    if arguments.action == "stop":
        return stop(arguments.prefix, arguments.data)
    return status(arguments.prefix, arguments.data)


if __name__ == "__main__":
    sys.exit(main())
