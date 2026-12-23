"""Build server/main.py into a standalone executable using PyInstaller."""
import os
import stat
import subprocess
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
MAIN_SCRIPT = BASE_DIR / "main.py"
DIST_DIR = BASE_DIR / "dist"
BUILD_DIR = BASE_DIR / "build"

HIDDEN_IMPORTS = [
    "uvicorn",
    "uvicorn.logging",
    "uvicorn.loops",
    "uvicorn.loops.auto",
    "uvicorn.protocols",
    "uvicorn.protocols.http",
    "uvicorn.protocols.http.auto",
    "uvicorn.protocols.websockets",
    "uvicorn.protocols.websockets.auto",
    "uvicorn.lifespan",
    "uvicorn.lifespan.on",
    "fastapi",
    "starlette",
    "pydantic",
    "ytmusicapi",
    "yt_dlp",
    "multipart",
]


def main() -> int:
    DIST_DIR.mkdir(parents=True, exist_ok=True)

    cmd = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--onefile",
        "--name",
        "vdj-backend",
        "--noconfirm",
        "--clean",
        "--distpath",
        str(DIST_DIR),
        "--workpath",
        str(BUILD_DIR),
        "--specpath",
        str(BUILD_DIR),
        "--collect-all",
        "ytmusicapi",
        "--collect-all",
        "yt_dlp",
    ]

    for mod in HIDDEN_IMPORTS:
        cmd.extend(["--hidden-import", mod])

    cmd.append(str(MAIN_SCRIPT))

    print("Building standalone backend executable...")
    print(" ".join(cmd))
    proc = subprocess.run(cmd, cwd=str(BASE_DIR))
    if proc.returncode != 0:
        print(f"PyInstaller build failed with exit code {proc.returncode}")
        return proc.returncode

    exe_name = "vdj-backend.exe" if os.name == "nt" else "vdj-backend"
    out_path = DIST_DIR / exe_name
    if out_path.is_file():
        if os.name != "nt":
            out_path.chmod(out_path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        size_mb = out_path.stat().st_size / (1024 * 1024)
        print(f"SUCCESS: Built {out_path} ({size_mb:.1f} MB)")
        return 0

    print(f"ERROR: Expected binary not found at {out_path}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
