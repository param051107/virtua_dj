import argparse
import html as html_lib
import importlib.util
import json
import mimetypes
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import traceback
import uuid
from pathlib import Path
from typing import Optional
from urllib.parse import parse_qs, quote, urlparse
import urllib.request

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response, StreamingResponse
from pydantic import BaseModel
import yt_dlp
from ytmusicapi import YTMusic

def get_writable_cache_dir() -> Path:
    """Return a writable OS user app-data cache folder (or /tmp on Vercel/serverless)."""
    env_override = os.environ.get("VDJ_CACHE_DIR", "").strip()
    if env_override:
        return Path(env_override)

    # Vercel / AWS Lambda serverless filesystems are read-only outside /tmp
    if os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"):
        return Path(tempfile.gettempdir()) / "VirtualDJLastWave" / "cache"

    if sys.platform == "win32":
        appdata = os.environ.get("APPDATA") or os.environ.get("LOCALAPPDATA")
        base = Path(appdata) if appdata else Path.home() / "AppData" / "Roaming"
        candidate = base / "VirtualDJLastWave" / "cache"
    elif sys.platform == "darwin":
        candidate = Path.home() / "Library" / "Application Support" / "VirtualDJLastWave" / "cache"
    else:
        xdg = os.environ.get("XDG_DATA_HOME")
        base = Path(xdg) if xdg else Path.home() / ".local" / "share"
        candidate = base / "VirtualDJLastWave" / "cache"

    try:
        candidate.mkdir(parents=True, exist_ok=True)
        return candidate
    except OSError:
        return Path(tempfile.gettempdir()) / "VirtualDJLastWave" / "cache"


BASE_DIR = Path(__file__).resolve().parent
CACHE_DIR = get_writable_cache_dir()
CACHE_DIR.mkdir(parents=True, exist_ok=True)
STEMS_DIR = CACHE_DIR / "stems"
STEMS_DIR.mkdir(parents=True, exist_ok=True)
STEM_NAMES = ("vocals", "drums", "bass", "other")

SUPPORTED_AUDIO_EXTENSIONS = {".mp3", ".wav", ".flac", ".m4a", ".ogg", ".opus"}
VIDEO_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{6,32}$")

ALLOWED_ORIGINS = [
    "https://dj-six-navy.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "*",
]

CACHE_MAX_FILES = max(1, int(os.environ.get("VDJ_CACHE_MAX_FILES", "5")))
CACHE_MAX_AGE_SECONDS = max(60, int(os.environ.get("VDJ_CACHE_MAX_AGE_SEC", str(15 * 60))))
MAX_AUDIO_BYTES = 50 * 1024 * 1024  # 50 MB safety cap per track

app = FastAPI(title="VirtualDJ + LastWave API", version="1.0.0")
@app.middleware("http")
async def strip_api_prefix(request: Request, call_next):
    path = request.scope.get("path", "")

    if path == "/api":
        request.scope["path"] = "/"
    elif path.startswith("/api/"):
        request.scope["path"] = path[4:]

    return await call_next(request)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _cors_headers(request: Optional[Request] = None) -> dict[str, str]:
    origin = request.headers.get("origin") if request is not None else None
    allow_origin = origin if origin in ALLOWED_ORIGINS[:-1] else "*"
    return {
        "Access-Control-Allow-Origin": allow_origin,
        "Access-Control-Allow-Methods": "*",
        "Access-Control-Allow-Headers": "*",
    }


@app.exception_handler(HTTPException)
def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
        headers={**_cors_headers(request), **(getattr(exc, "headers", None) or {})},
    )


@app.exception_handler(Exception)
def global_exception_handler(request: Request, exc: Exception):
    print(f"[ERROR] Unhandled exception on {request.method} {request.url.path}:", flush=True)
    traceback.print_exc(file=sys.stdout)
    sys.stdout.flush()
    return JSONResponse(
        status_code=500,
        content={"detail": str(exc) or "Internal server error"},
        headers=_cors_headers(request),
    )

ytmusic: Optional[YTMusic] = None


def get_ytmusic() -> YTMusic:
    global ytmusic
    if ytmusic is None:
        ytmusic = YTMusic()
    return ytmusic


def parse_duration_to_seconds(duration_str: Optional[str]) -> Optional[int]:
    if not duration_str or not isinstance(duration_str, str):
        return None
    parts = duration_str.strip().split(":")
    try:
        nums = [int(p) for p in parts]
    except ValueError:
        return None
    if len(nums) == 2:
        return nums[0] * 60 + nums[1]
    if len(nums) == 3:
        return nums[0] * 3600 + nums[1] * 60 + nums[2]
    return None


def format_seconds(seconds: Optional[float]) -> str:
    if seconds is None or seconds < 0:
        return "--:--"
    total = int(round(seconds))
    mins, secs = divmod(total, 60)
    hrs, mins = divmod(mins, 60)
    if hrs > 0:
        return f"{hrs}:{mins:02d}:{secs:02d}"
    return f"{mins}:{secs:02d}"


def find_cached_file(video_id: str) -> Optional[Path]:
    for ext in (".m4a", ".webm", ".opus", ".ogg", ".mp3", ".mp4", ".aac", ".flac", ".wav"):
        candidate = CACHE_DIR / f"{video_id}{ext}"
        if candidate.is_file() and candidate.stat().st_size > 0:
            return candidate
    for candidate in CACHE_DIR.glob(f"{video_id}.*"):
        if (
            candidate.is_file()
            and candidate.suffix.lower() not in {".part", ".ytdl", ".temp"}
            and not candidate.name.startswith(".tmp_")
            and candidate.stat().st_size > 0
        ):
            return candidate
    return None


# Per-video_id locks prevent /stream, /stems, and /prefetch from racing or corrupting cache files
_DL_LOCKS_GUARD = threading.Lock()
_DL_THREAD_LOCKS: dict[str, threading.Lock] = {}
_CACHE_PRUNE_LOCK = threading.Lock()


def _get_thread_lock(video_id: str) -> threading.Lock:
    with _DL_LOCKS_GUARD:
        lock = _DL_THREAD_LOCKS.get(video_id)
        if lock is None:
            # Keep lock map bounded on long-running cloud instances
            if len(_DL_THREAD_LOCKS) > 200:
                stale_keys = [k for k, lk in _DL_THREAD_LOCKS.items() if not lk.locked()]
                for k in stale_keys[:100]:
                    _DL_THREAD_LOCKS.pop(k, None)
            lock = threading.Lock()
            _DL_THREAD_LOCKS[video_id] = lock
        return lock


def prune_cache_dir(keep_path: Optional[Path] = None) -> None:
    """Evict expired or excess cached audio files so Render's ephemeral disk/RAM stays bounded."""
    if not _CACHE_PRUNE_LOCK.acquire(blocking=False):
        return
    try:
        now = time.time()
        keep_resolved = keep_path.resolve() if keep_path is not None and keep_path.exists() else None
        audio_files: list[tuple[float, Path]] = []

        for entry in CACHE_DIR.iterdir():
            try:
                if entry.is_dir() and entry.name.startswith(".tmp_"):
                    if now - entry.stat().st_mtime > 600:
                        shutil.rmtree(entry, ignore_errors=True)
                    continue
                if not entry.is_file():
                    continue
                if entry.suffix.lower() in {".part", ".ytdl", ".temp"}:
                    if now - entry.stat().st_mtime > 600:
                        entry.unlink(missing_ok=True)
                    continue
                if entry.suffix.lower() not in SUPPORTED_AUDIO_EXTENSIONS | {".mp4", ".webm", ".aac"}:
                    continue
                mtime = entry.stat().st_mtime
                if keep_resolved is not None and entry.resolve() == keep_resolved:
                    audio_files.append((now, entry))
                    continue
                if now - mtime > CACHE_MAX_AGE_SECONDS:
                    entry.unlink(missing_ok=True)
                    continue
                audio_files.append((mtime, entry))
            except OSError:
                continue

        # Enforce max cached tracks (keep the most recently accessed/downloaded CACHE_MAX_FILES tracks)
        if len(audio_files) > CACHE_MAX_FILES:
            audio_files.sort(key=lambda item: item[0], reverse=True)
            for _mtime, old_file in audio_files[CACHE_MAX_FILES:]:
                if keep_resolved is not None and old_file.resolve() == keep_resolved:
                    continue
                try:
                    old_file.unlink(missing_ok=True)
                except OSError:
                    pass

        # Clean abandoned temporary stem directories
        if STEMS_DIR.is_dir():
            for sdir in STEMS_DIR.iterdir():
                try:
                    if sdir.is_dir() and sdir.name.startswith("_tmp_") and now - sdir.stat().st_mtime > 900:
                        shutil.rmtree(sdir, ignore_errors=True)
                except OSError:
                    continue
    finally:
        _CACHE_PRUNE_LOCK.release()


# Prune stale cache leftovers immediately on boot
prune_cache_dir()


def _touch_file(path: Path) -> None:
    try:
        os.utime(str(path), None)
    except OSError:
        pass


def ensure_cached_audio_sync(video_id: str, retries: int = 2) -> Path:
    """Atomically download audio into a temp folder (*.part) and rename to final cache path."""
    cached = find_cached_file(video_id)
    if cached is not None:
        _touch_file(cached)
        return cached

    tlock = _get_thread_lock(video_id)
    with tlock:
        # Double-check after acquiring lock in case another worker just finished it
        cached = find_cached_file(video_id)
        if cached is not None:
            _touch_file(cached)
            return cached

        url = f"https://www.youtube.com/watch?v={video_id}"
        tmp_dir = CACHE_DIR / f".tmp_{video_id}_{uuid.uuid4().hex[:8]}"
        tmp_dir.mkdir(parents=True, exist_ok=True)
        format_candidates = [
            "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio",
            "bestaudio/best",
        ]
        last_exc: Optional[Exception] = None

        try:
            for fmt in format_candidates:
                # Wipe partial leftovers from a prior failed format attempt
                for leftover in tmp_dir.glob("*"):
                    try:
                        if leftover.is_file():
                            leftover.unlink()
                    except OSError:
                        pass

                ydl_opts = {
                    "format": fmt,
                    "outtmpl": str(tmp_dir / "audio.%(ext)s"),
                    "quiet": True,
                    "no_warnings": True,
                    "noplaylist": True,
                    "nopart": False,
                    "retries": retries,
                    "socket_timeout": 20,
                    "max_filesize": MAX_AUDIO_BYTES,
                    "overwrites": True,
                }
                cookies_file = os.environ.get("YOUTUBE_COOKIES_FILE")

                if cookies_file and os.path.isfile(cookies_file):
                    ydl_opts["cookiefile"] = cookies_file
                try:
                    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                        ydl.download([url])

                    downloaded = [
                        p
                        for p in tmp_dir.glob("audio.*")
                        if p.is_file()
                        and p.suffix.lower() not in {".part", ".ytdl", ".temp"}
                        and p.stat().st_size > 0
                    ]
                    if downloaded:
                        src = downloaded[0]
                        final_ext = src.suffix.lower() or ".m4a"
                        final_path = CACHE_DIR / f"{video_id}{final_ext}"
                        # Atomic replace ensures readers never observe half-written files
                        os.replace(str(src), str(final_path))
                        _touch_file(final_path)
                        prune_cache_dir(keep_path=final_path)
                        return final_path
                except Exception as exc:
                    print(f"[WARN] yt-dlp format '{fmt}' failed for {video_id}: {exc}", flush=True)
                    traceback.print_exc(file=sys.stdout)
                    sys.stdout.flush()
                    last_exc = exc
                    continue

            if last_exc is not None:
                raise RuntimeError(f"Failed to download audio stream for {video_id}: {last_exc}") from last_exc
            raise RuntimeError(f"Audio stream for {video_id} was not found after download")
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)


def guess_media_type(path: Path) -> str:
    ext = path.suffix.lower()
    mapping = {
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".flac": "audio/flac",
        ".m4a": "audio/mp4",
        ".ogg": "audio/ogg",
        ".opus": "audio/ogg",
        ".webm": "audio/webm",
        ".aac": "audio/aac",
        ".mp4": "audio/mp4",
    }
    if ext in mapping:
        return mapping[ext]
    guessed, _ = mimetypes.guess_type(str(path))
    return guessed or "application/octet-stream"


@app.get("/health")
def health():
    return {"status": "ok"}


def format_song_result(item: dict) -> Optional[dict]:
    video_id = item.get("videoId")
    if not video_id:
        return None

    artists = item.get("artists") or []
    artist_name = ", ".join(
        a.get("name", "") for a in artists if isinstance(a, dict) and a.get("name")
    ) or "Unknown Artist"

    album_info = item.get("album")
    album_name = album_info.get("name", "") if isinstance(album_info, dict) else ""

    thumbnails = item.get("thumbnails") or []
    thumbnail_url = ""
    if thumbnails:
        thumbnail_url = thumbnails[-1].get("url", "") if isinstance(thumbnails[-1], dict) else ""

    duration_text = item.get("duration") or ""
    duration_seconds = item.get("duration_seconds")
    if duration_seconds is None:
        duration_seconds = parse_duration_to_seconds(duration_text)
    if not duration_text and duration_seconds is not None:
        duration_text = format_seconds(duration_seconds)

    return {
        "id": video_id,
        "title": item.get("title") or "Untitled Track",
        "artist": artist_name,
        "duration": duration_text or "--:--",
        "duration_seconds": duration_seconds,
        "thumbnail": thumbnail_url,
        "album": album_name,
        "source": "LastWave Online",
    }


@app.get("/trending")
def trending_songs():
    try:
        client = get_ytmusic()
        results = []
        seen = set()

        # Try charts first for genuine trending picks
        try:
            charts = client.get_charts(country="ZZ")
            chart_items = (
                charts.get("songs", {}).get("items", [])
                or charts.get("trending", {}).get("items", [])
                or []
            )
            for item in chart_items:
                formatted = format_song_result(item)
                if formatted and formatted["id"] not in seen:
                    seen.add(formatted["id"])
                    results.append(formatted)
                if len(results) >= 15:
                    break
        except Exception:
            pass

        # Fallback to curated Quick Picks search so list is always populated
        if not results:
            raw_results = client.search("global top hits dance club", filter="songs", limit=15)
            for item in raw_results or []:
                formatted = format_song_result(item)
                if formatted and formatted["id"] not in seen:
                    seen.add(formatted["id"])
                    results.append(formatted)

        return {"results": results, "category": "Trending / Quick Picks"}
    except Exception as exc:
        print(f"[ERROR] /trending failed: {exc}", flush=True)
        traceback.print_exc(file=sys.stdout)
        sys.stdout.flush()
        raise HTTPException(status_code=502, detail=f"Failed to load trending picks: {exc}") from exc


@app.get("/verify-provider")
def verify_provider(url: str = Query(..., min_length=1, description="LastWave Provider Module URL")):
    raw_url = url.strip()
    parsed = urlparse(raw_url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(status_code=400, detail="Provider URL must start with http:// or https://")

    req = urllib.request.Request(
        raw_url,
        headers={"User-Agent": "VirtualDJ-LastWave/1.0"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            status_code = getattr(resp, "status", 200)
            content_type = resp.headers.get("Content-Type", "")
            return {
                "connected": 200 <= status_code < 400,
                "status_code": status_code,
                "url": raw_url,
                "content_type": content_type,
            }
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not reach provider module URL: {exc}") from exc


@app.get("/search")
def search_songs(q: str = Query(..., min_length=1, description="Search query")):
    query = q.strip()
    if not query:
        return {"results": []}

    try:
        client = get_ytmusic()
        raw_results = client.search(query, filter="songs", limit=15)
    except Exception as exc:
        print(f"[ERROR] /search failed for '{query}': {exc}", flush=True)
        traceback.print_exc(file=sys.stdout)
        sys.stdout.flush()
        raise HTTPException(status_code=502, detail=f"LastWave search failed: {exc}") from exc

    results = []
    for item in raw_results or []:
        formatted = format_song_result(item)
        if formatted:
            results.append(formatted)

    return {"results": results}


@app.get("/stream/{video_id}")
def stream_audio(video_id: str):
    if not VIDEO_ID_PATTERN.match(video_id):
        raise HTTPException(status_code=400, detail="Invalid video_id format")

    try:
        cached = ensure_cached_audio_sync(video_id, retries=2)
    except Exception as exc:
        print(f"[ERROR] /stream/{video_id} failed: {exc}", flush=True)
        traceback.print_exc(file=sys.stdout)
        sys.stdout.flush()
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    return FileResponse(
        path=str(cached),
        media_type=guess_media_type(cached),
        filename=cached.name,
        headers={
            "Accept-Ranges": "bytes",
            "Cache-Control": "public, max-age=900",
        },
    )


def find_stem_files(video_id: str) -> dict[str, Path]:
    track_dir = STEMS_DIR / video_id
    found: dict[str, Path] = {}
    if not track_dir.is_dir():
        return found
    for stem in STEM_NAMES:
        for ext in (".wav", ".mp3", ".m4a", ".flac", ".ogg"):
            cand = track_dir / f"{stem}{ext}"
            if cand.is_file() and cand.stat().st_size > 0:
                found[stem] = cand
                break
    return found


@app.post("/stems/{video_id}")
def generate_stems(video_id: str):
    if not VIDEO_ID_PATTERN.match(video_id):
        raise HTTPException(status_code=400, detail="Invalid video_id format")

    # Return immediately if already separated & cached
    existing = find_stem_files(video_id)
    if len(existing) == 4:
        return {
            "status": "ready",
            "video_id": video_id,
            "stems": {name: f"/stems/{video_id}/{name}" for name in STEM_NAMES},
        }

    # Check if demucs is installed in the active Python environment
    if importlib.util.find_spec("demucs") is None:
        return {
            "status": "unavailable",
            "video_id": video_id,
            "message": "Demucs is not installed on the server. Install it inside server/.venv with: pip install demucs torch torchaudio",
        }

    # Ensure source audio is downloaded & cached atomically first
    try:
        cached = ensure_cached_audio_sync(video_id, retries=2)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to download audio before stem separation: {exc}",
        ) from exc

    # Run demucs 4-stem separation (htdemucs)
    tmp_out = STEMS_DIR / f"_tmp_{video_id}"
    final_dir = STEMS_DIR / video_id
    try:
        if tmp_out.exists():
            shutil.rmtree(tmp_out, ignore_errors=True)
        tmp_out.mkdir(parents=True, exist_ok=True)
        final_dir.mkdir(parents=True, exist_ok=True)

        cmd = [
            sys.executable,
            "-m",
            "demucs",
            "-n",
            "htdemucs",
            "-o",
            str(tmp_out),
            str(cached),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
        if proc.returncode != 0:
            raise HTTPException(
                status_code=500,
                detail=f"Demucs failed: {(proc.stderr or proc.stdout or '').strip()[:400]}",
            )

        # Locate output directory containing vocals.wav / drums.wav / bass.wav / other.wav
        located_dir = None
        for p in tmp_out.rglob("vocals.*"):
            if p.is_file():
                located_dir = p.parent
                break
        if located_dir is None:
            raise HTTPException(status_code=500, detail="Demucs completed but stem files were not found")

        for stem in STEM_NAMES:
            matches = list(located_dir.glob(f"{stem}.*"))
            if matches:
                src = matches[0]
                shutil.move(str(src), str(final_dir / src.name))
    finally:
        if tmp_out.exists():
            shutil.rmtree(tmp_out, ignore_errors=True)

    ready = find_stem_files(video_id)
    if len(ready) < 4:
        raise HTTPException(status_code=500, detail="Incomplete stem separation output")

    return {
        "status": "ready",
        "video_id": video_id,
        "stems": {name: f"/stems/{video_id}/{name}" for name in STEM_NAMES},
    }


@app.get("/stems/{video_id}/{stem_name}")
def serve_stem_audio(video_id: str, stem_name: str):
    if not VIDEO_ID_PATTERN.match(video_id):
        raise HTTPException(status_code=400, detail="Invalid video_id format")
    stem = stem_name.lower().strip()
    if stem not in STEM_NAMES:
        raise HTTPException(status_code=400, detail=f"Invalid stem name. Allowed: {STEM_NAMES}")

    stems = find_stem_files(video_id)
    target = stems.get(stem)
    if target is None or not target.is_file():
        raise HTTPException(status_code=404, detail=f"Stem '{stem}' not prepared for {video_id}")

    return FileResponse(
        path=str(target),
        media_type=guess_media_type(target),
        filename=f"{video_id}_{stem}{target.suffix}",
        headers={"Accept-Ranges": "bytes"},
    )


def parse_filename_metadata(path: Path) -> tuple[str, str]:
    stem = path.stem.strip()
    if " - " in stem:
        artist, title = stem.split(" - ", 1)
        return title.strip() or stem, artist.strip() or "Unknown Artist"
    return stem, "Local Artist"


@app.get("/lastwave-local")
def scan_lastwave_local(folder: str = Query(..., min_length=1, description="Folder path to scan")):
    raw_folder = folder.strip().strip('"').strip("'")
    if not raw_folder:
        raise HTTPException(status_code=400, detail="Folder path is required")

    expanded = os.path.expandvars(os.path.expanduser(raw_folder))
    root = Path(expanded)
    if not root.exists():
        raise HTTPException(status_code=404, detail=f"Folder not found: {root}")
    if not root.is_dir():
        raise HTTPException(status_code=400, detail=f"Path is not a directory: {root}")

    tracks = []
    try:
        for dirpath, _dirnames, filenames in os.walk(root):
            base = Path(dirpath)
            for fname in filenames:
                fpath = base / fname
                if fpath.suffix.lower() not in SUPPORTED_AUDIO_EXTENSIONS:
                    continue
                try:
                    stat = fpath.stat()
                except OSError:
                    continue

                title, artist = parse_filename_metadata(fpath)
                album = fpath.parent.name if fpath.parent != root else root.name
                tracks.append(
                    {
                        "id": f"local:{str(fpath.resolve())}",
                        "title": title,
                        "artist": artist,
                        "album": album,
                        "duration": "--:--",
                        "duration_seconds": None,
                        "thumbnail": "",
                        "path": str(fpath.resolve()),
                        "filename": fpath.name,
                        "extension": fpath.suffix.lower().lstrip("."),
                        "size_bytes": stat.st_size,
                        "modified": stat.st_mtime,
                        "source": "LastWave Sync",
                    }
                )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=f"Permission denied scanning folder: {exc}") from exc

    tracks.sort(key=lambda t: (t["title"].lower(), t["artist"].lower()))
    return {"folder": str(root.resolve()), "count": len(tracks), "results": tracks}


@app.get("/local-file")
def serve_local_file(path: str = Query(..., min_length=1, description="Absolute path to audio file")):
    raw_path = path.strip().strip('"').strip("'")
    if not raw_path:
        raise HTTPException(status_code=400, detail="File path is required")

    target = Path(os.path.expandvars(os.path.expanduser(raw_path)))
    try:
        resolved = target.resolve(strict=True)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"Audio file not found: {target}")
    except OSError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid file path: {exc}") from exc

    if not resolved.is_file():
        raise HTTPException(status_code=400, detail="Path is not a file")

    if resolved.suffix.lower() not in SUPPORTED_AUDIO_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio format '{resolved.suffix}'. Allowed: {sorted(SUPPORTED_AUDIO_EXTENSIONS)}",
        )

    return FileResponse(
        path=str(resolved),
        media_type=guess_media_type(resolved),
        filename=resolved.name,
        headers={"Accept-Ranges": "bytes"},
    )


# ============================================================
# SQUARE INTEGRATION: Spotify Importer & Phone-to-DJ LAN Bridge
# ============================================================

REMOTE_LOCK = threading.Lock()
REMOTE_QUEUE: list[dict] = []
REMOTE_SEQ = 0


def get_local_lan_ip() -> str:
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.connect(("8.8.8.8", 80))
        ip = sock.getsockname()[0]
        sock.close()
        return ip
    except Exception:
        return "127.0.0.1"


def parse_spotify_url(raw_url: str) -> tuple[Optional[str], Optional[str]]:
    text = raw_url.strip()
    uri_match = re.match(r"^spotify:(track|playlist|album):([A-Za-z0-9]+)$", text)
    if uri_match:
        return uri_match.group(1), uri_match.group(2)

    m = re.search(
        r"open\.spotify\.com/(?:intl-[a-z]{2}/)?(?:embed/)?(track|playlist|album)/([A-Za-z0-9]+)",
        text,
    )
    if m:
        return m.group(1), m.group(2)
    return None, None


def extract_youtube_video_id(raw_url: str) -> Optional[str]:
    parsed = urlparse(raw_url.strip())
    if "youtu.be" in parsed.netloc:
        vid = parsed.path.lstrip("/").split("/")[0]
        return vid if VIDEO_ID_PATTERN.match(vid) else None
    if "youtube.com" in parsed.netloc:
        qs = parse_qs(parsed.query)
        if "v" in qs and qs["v"]:
            vid = qs["v"][0]
            return vid if VIDEO_ID_PATTERN.match(vid) else None
    return None


def fetch_url_text(url: str, timeout: int = 8) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def parse_og_meta(page_html: str) -> dict[str, str]:
    meta: dict[str, str] = {}
    for match in re.finditer(
        r'<meta[^>]+property=["\'](og:[^"\']+)["\'][^>]+content=["\']([^"\']*)["\']',
        page_html,
        flags=re.IGNORECASE,
    ):
        meta[match.group(1).lower()] = html_lib.unescape(match.group(2))
    for match in re.finditer(
        r'<meta[^>]+content=["\']([^"\']*)["\'][^>]+property=["\'](og:[^"\']+)["\']',
        page_html,
        flags=re.IGNORECASE,
    ):
        meta.setdefault(match.group(2).lower(), html_lib.unescape(match.group(1)))
    return meta


@app.get("/spotify/import")
def spotify_import(url: str = Query(..., min_length=1, description="Spotify track, playlist, or album URL")):
    kind, spotify_id = parse_spotify_url(url)
    if not kind or not spotify_id:
        raise HTTPException(
            status_code=400,
            detail="Invalid Spotify URL. Paste a Spotify track, playlist, or album link.",
        )

    results: list[dict] = []
    collection_name = f"Spotify {kind.title()}"
    cover_image = ""

    # 1. Try public Spotify Embed JSON (__NEXT_DATA__) — no paid API key needed!
    try:
        embed_url = f"https://open.spotify.com/embed/{kind}/{spotify_id}"
        embed_html = fetch_url_text(embed_url, timeout=10)
        next_data_match = re.search(
            r'<script[^>]+id=["\']__NEXT_DATA__["\'][^>]*>(.*?)</script>',
            embed_html,
            flags=re.DOTALL | re.IGNORECASE,
        )
        if next_data_match:
            data = json.loads(next_data_match.group(1))
            entity = (
                data.get("props", {})
                .get("pageProps", {})
                .get("state", {})
                .get("data", {})
                .get("entity", {})
            )
            if isinstance(entity, dict):
                collection_name = entity.get("name") or entity.get("title") or collection_name
                visual_sources = (
                    entity.get("visualIdentity", {}).get("image")
                    or entity.get("coverArt", {}).get("sources")
                    or []
                )
                if visual_sources and isinstance(visual_sources, list):
                    cover_image = visual_sources[-1].get("url", "") or visual_sources[0].get("url", "")

                if kind == "track":
                    artists_list = entity.get("artists") or []
                    artist_str = ", ".join(
                        a.get("name", "") for a in artists_list if isinstance(a, dict) and a.get("name")
                    ) or "Spotify Artist"
                    dur_ms = entity.get("duration") or 0
                    dur_sec = int(round(dur_ms / 1000)) if dur_ms > 0 else None
                    results.append(
                        {
                            "id": f"sp:{spotify_id}",
                            "spotify_id": spotify_id,
                            "title": entity.get("name") or entity.get("title") or "Untitled Track",
                            "artist": artist_str,
                            "album": collection_name,
                            "duration": format_seconds(dur_sec) if dur_sec else "--:--",
                            "duration_seconds": dur_sec,
                            "thumbnail": cover_image,
                            "source": "square-spotify",
                        }
                    )
                else:
                    track_list = entity.get("trackList") or []
                    for idx, item in enumerate(track_list):
                        if not isinstance(item, dict):
                            continue
                        uri = item.get("uri") or ""
                        item_id = uri.split(":")[-1] if ":" in uri else f"{spotify_id}_{idx}"
                        dur_ms = item.get("duration") or 0
                        dur_sec = int(round(dur_ms / 1000)) if dur_ms > 0 else None
                        artist_str = (
                            item.get("subtitle")
                            or item.get("artists")
                            or "Spotify Artist"
                        )
                        if isinstance(artist_str, list):
                            artist_str = ", ".join(
                                a.get("name", "") if isinstance(a, dict) else str(a) for a in artist_str
                            )
                        results.append(
                            {
                                "id": f"sp:{item_id}",
                                "spotify_id": item_id,
                                "title": item.get("title") or item.get("name") or f"Track {idx + 1}",
                                "artist": str(artist_str).replace("\u00a0", " "),
                                "album": collection_name,
                                "duration": format_seconds(dur_sec) if dur_sec else "--:--",
                                "duration_seconds": dur_sec,
                                "thumbnail": cover_image,
                                "source": "square-spotify",
                            }
                        )
    except Exception:
        pass

    # 2. Fallback to OpenGraph meta tags if embed parsing produced nothing
    if not results:
        try:
            page_html = fetch_url_text(f"https://open.spotify.com/{kind}/{spotify_id}", timeout=8)
            og = parse_og_meta(page_html)
            raw_title = og.get("og:title") or ""
            og_desc = og.get("og:description") or ""
            og_img = og.get("og:image") or cover_image
            if raw_title:
                collection_name = raw_title
                artist_guess = og_desc.split(" · ")[0].strip() if " · " in og_desc else "Spotify Artist"
                results.append(
                    {
                        "id": f"sp:{spotify_id}",
                        "spotify_id": spotify_id,
                        "title": raw_title,
                        "artist": artist_guess or "Spotify Artist",
                        "album": f"Spotify {kind.title()}",
                        "duration": "--:--",
                        "duration_seconds": None,
                        "thumbnail": og_img,
                        "source": "square-spotify",
                    }
                )
        except Exception as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Could not fetch Spotify metadata: {exc}",
            ) from exc

    if not results:
        raise HTTPException(status_code=404, detail="No tracks found at that Spotify URL.")

    return {
        "kind": kind,
        "id": spotify_id,
        "name": collection_name,
        "image": cover_image,
        "count": len(results),
        "results": results,
    }


@app.get("/network-info")
def network_info():
    ip = get_local_lan_ip()
    return {
        "ip": ip,
        "port": 8000,
        "remote_url": f"http://{ip}:8000/remote",
    }


class RemoteQueuePayload(BaseModel):
    action: str = "queue"  # "deckA" | "deckB" | "queue"
    track: Optional[dict] = None
    url: Optional[str] = None
    query: Optional[str] = None


@app.post("/remote/queue")
def push_remote_command(payload: RemoteQueuePayload):
    global REMOTE_SEQ
    action = payload.action if payload.action in ("deckA", "deckB", "queue") else "queue"
    resolved_track = payload.track

    # Auto-resolve shared link (Spotify or YouTube Music)
    if resolved_track is None and payload.url:
        raw_url = payload.url.strip()
        sp_kind, _sp_id = parse_spotify_url(raw_url)
        yt_id = extract_youtube_video_id(raw_url)

        if sp_kind:
            imported = spotify_import(raw_url)
            if imported.get("results"):
                resolved_track = imported["results"][0]
        elif yt_id:
            resolved_track = {
                "id": yt_id,
                "title": f"YouTube Track ({yt_id})",
                "artist": "Phone Remote",
                "duration": "--:--",
                "thumbnail": f"https://i.ytimg.com/vi/{yt_id}/hqdefault.jpg",
                "source": "lastwave",
            }
        else:
            # Treat unknown URL text as a search query fallback
            payload.query = raw_url

    # Auto-resolve plain search query
    if resolved_track is None and payload.query:
        q = payload.query.strip()
        if q:
            search_resp = search_songs(q)
            if search_resp.get("results"):
                resolved_track = search_resp["results"][0]

    if resolved_track is None:
        raise HTTPException(status_code=400, detail="No track, valid URL, or matching query found.")

    with REMOTE_LOCK:
        REMOTE_SEQ += 1
        item = {
            "seq": REMOTE_SEQ,
            "action": action,
            "track": resolved_track,
            "timestamp": time.time(),
        }
        REMOTE_QUEUE.append(item)
        if len(REMOTE_QUEUE) > 100:
            del REMOTE_QUEUE[:-100]

    return {"status": "ok", "item": item}


@app.get("/remote/queue")
def get_remote_commands(since: int = Query(0, ge=0)):
    with REMOTE_LOCK:
        items = [c for c in REMOTE_QUEUE if c["seq"] > since]
        latest = REMOTE_SEQ
    return {"latest_seq": latest, "items": items}


@app.get("/remote", response_class=HTMLResponse)
def mobile_remote_page():
    return """<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <title>Square + VirtualDJ Remote</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { background: #000; color: #fff; min-height: 100vh; padding: 18px 14px 40px; }
    .card { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.14); border-radius: 16px; padding: 14px; backdrop-filter: blur(20px); margin-bottom: 14px; }
    h1 { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 4px; display:flex; align-items:center; gap:8px; }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 10px #22c55e; }
    p.sub { color: #9ca3af; font-size: 12px; margin-bottom: 14px; }
    input { width: 100%; padding: 12px 14px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.16); background: rgba(0,0,0,0.65); color: #fff; font-size: 14px; outline: none; margin-bottom: 10px; }
    input:focus { border-color: #00A8E8; }
    .row { display: flex; gap: 8px; }
    button { flex: 1; padding: 11px 10px; border-radius: 12px; border: none; font-weight: 800; font-size: 12.5px; cursor: pointer; }
    .btn-search { background: #fff; color: #000; margin-bottom: 8px; width: 100%; }
    .btn-a { background: #00A8E8; color: #000; }
    .btn-b { background: #E53935; color: #fff; }
    .btn-q { background: rgba(255,255,255,0.14); color: #fff; border: 1px solid rgba(255,255,255,0.2); }
    .track { display: flex; gap: 10px; align-items: center; padding: 10px; border-radius: 12px; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); margin-top: 8px; }
    .track img { width: 46px; height: 46px; border-radius: 8px; object-fit: cover; flex-shrink: 0; }
    .meta { flex: 1; min-width: 0; }
    .title { font-size: 13px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .artist { font-size: 11px; color: #9ca3af; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .toast { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); background: #22c55e; color: #000; font-weight: 800; font-size: 12px; padding: 9px 16px; border-radius: 99px; display: none; box-shadow: 0 4px 18px rgba(0,0,0,0.6); }
  </style>
</head>
<body>
  <div class="card">
    <h1><span class="dot"></span> Square DJ Remote</h1>
    <p class="sub">Paste a Spotify / YouTube Music link or search songs to send straight to your laptop.</p>
    <input id="q" type="text" placeholder="Song name or Spotify / YouTube link..." />
    <button class="btn-search" onclick="doSearch()">Search Songs</button>
    <div class="row">
      <button class="btn-a" onclick="sendLink('deckA')">Send to Deck A</button>
      <button class="btn-b" onclick="sendLink('deckB')">Send to Deck B</button>
      <button class="btn-q" onclick="sendLink('queue')">+ Queue</button>
    </div>
  </div>
  <div id="results"></div>
  <div id="toast" class="toast"></div>
  <script>
    function showToast(msg, ok=true) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.style.background = ok ? '#22c55e' : '#ef4444';
      t.style.color = ok ? '#000' : '#fff';
      t.style.display = 'block';
      setTimeout(() => t.style.display = 'none', 2200);
    }
    async function sendPayload(body, label) {
      try {
        const res = await fetch('/remote/queue', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error('Failed');
        showToast(label || 'Sent to laptop!');
      } catch (e) {
        showToast('Could not send track', false);
      }
    }
    function sendLink(action) {
      const val = document.getElementById('q').value.trim();
      if (!val) return showToast('Enter a song or link first', false);
      const isUrl = val.startsWith('http') || val.startsWith('spotify:');
      sendPayload({ action, url: isUrl ? val : null, query: isUrl ? null : val }, 'Sent to ' + action.toUpperCase() + '!');
    }
    async function doSearch() {
      const val = document.getElementById('q').value.trim();
      if (!val) return;
      if (val.startsWith('http') || val.startsWith('spotify:')) return sendLink('queue');
      const wrap = document.getElementById('results');
      wrap.innerHTML = '<p class="sub" style="text-align:center;">Searching...</p>';
      try {
        const res = await fetch('/search?q=' + encodeURIComponent(val));
        const data = await res.json();
        const items = data.results || [];
        wrap.innerHTML = '';
        items.forEach(tr => {
          const el = document.createElement('div');
          el.className = 'card';
          el.style.padding = '10px';
          const row = document.createElement('div');
          row.className = 'track';
          row.style.cssText = 'margin-top:0;border:none;padding:0;background:transparent;';
          const img = document.createElement('img');
          img.src = tr.thumbnail || '';
          img.onerror = () => { img.style.display = 'none'; };
          const meta = document.createElement('div');
          meta.className = 'meta';
          const titleEl = document.createElement('div');
          titleEl.className = 'title';
          titleEl.textContent = tr.title || 'Untitled';
          const artistEl = document.createElement('div');
          artistEl.className = 'artist';
          artistEl.textContent = (tr.artist || 'Unknown') + (tr.duration ? ' • ' + tr.duration : '');
          meta.appendChild(titleEl);
          meta.appendChild(artistEl);
          row.appendChild(img);
          row.appendChild(meta);
          const btnRow = document.createElement('div');
          btnRow.className = 'row';
          btnRow.style.marginTop = '8px';
          const btnA = document.createElement('button');
          btnA.className = 'btn-a';
          btnA.textContent = 'Deck A';
          btnA.onclick = () => sendPayload({ action: 'deckA', track: tr }, 'Sent to Deck A');
          const btnB = document.createElement('button');
          btnB.className = 'btn-b';
          btnB.textContent = 'Deck B';
          btnB.onclick = () => sendPayload({ action: 'deckB', track: tr }, 'Sent to Deck B');
          const btnQ = document.createElement('button');
          btnQ.className = 'btn-q';
          btnQ.textContent = '+ Queue';
          btnQ.onclick = () => sendPayload({ action: 'queue', track: tr }, 'Added to Queue');
          btnRow.appendChild(btnA);
          btnRow.appendChild(btnB);
          btnRow.appendChild(btnQ);
          el.appendChild(row);
          el.appendChild(btnRow);
          wrap.appendChild(el);
        });
      } catch {
        wrap.innerHTML = '<p class="sub" style="text-align:center;color:#f87171;">Search failed.</p>';
      }
    }
  </script>
</body>
</html>"""


# ============================================================
# SPOTIFRY INTEGRATION: JioSaavn 320K, Pre-Fetch, Lyrics & Backup
# ============================================================

PREFETCH_LOCK = threading.Lock()
PREFETCH_INFLIGHT: set[str] = set()


def _fetch_jiosaavn_songs(query: str, limit: int = 10) -> list[dict]:
    encoded = quote(query)
    endpoints = [
        f"https://saavn.dev/api/search/songs?query={encoded}&limit={limit}",
        f"https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query={encoded}&limit={limit}",
    ]
    for api_url in endpoints:
        try:
            raw = fetch_url_text(api_url, timeout=6)
            data = json.loads(raw)
            items = data.get("data", {}).get("results") or data.get("results") or []
            if not isinstance(items, list) or not items:
                continue

            results: list[dict] = []
            for item in items:
                if not isinstance(item, dict):
                    continue
                sid = str(item.get("id") or "")
                title = html_lib.unescape(str(item.get("name") or item.get("title") or "Untitled"))

                # Pick highest quality downloadUrl (320kbps preferred)
                dl_urls = item.get("downloadUrl") or []
                stream_url = ""
                best_quality = "320K"
                if isinstance(dl_urls, list) and dl_urls:
                    for entry in dl_urls:
                        if isinstance(entry, dict) and str(entry.get("quality", "")).startswith("320"):
                            stream_url = entry.get("url") or entry.get("link") or ""
                            best_quality = "320K"
                            break
                    if not stream_url:
                        last_entry = dl_urls[-1]
                        if isinstance(last_entry, dict):
                            stream_url = last_entry.get("url") or last_entry.get("link") or ""
                            best_quality = str(last_entry.get("quality") or "160K").replace("kbps", "K").upper()

                if not stream_url:
                    continue

                # Cover art
                imgs = item.get("image") or []
                thumb = ""
                if isinstance(imgs, list) and imgs:
                    last_img = imgs[-1]
                    thumb = (last_img.get("url") or last_img.get("link") or "") if isinstance(last_img, dict) else str(last_img)

                # Artist
                artist = ""
                artists_obj = item.get("artists")
                if isinstance(artists_obj, dict) and isinstance(artists_obj.get("primary"), list):
                    artist = ", ".join(
                        a.get("name", "") for a in artists_obj["primary"] if isinstance(a, dict) and a.get("name")
                    )
                if not artist:
                    artist = str(item.get("primaryArtists") or "JioSaavn Artist")

                dur_raw = item.get("duration")
                dur_sec = None
                try:
                    dur_sec = int(float(dur_raw)) if dur_raw is not None else None
                except (ValueError, TypeError):
                    dur_sec = parse_duration_to_seconds(str(dur_raw))

                album_obj = item.get("album")
                album_name = album_obj.get("name", "") if isinstance(album_obj, dict) else str(album_obj or "")

                results.append(
                    {
                        "id": f"js:{sid}",
                        "title": title,
                        "artist": html_lib.unescape(artist),
                        "album": html_lib.unescape(album_name),
                        "duration": format_seconds(dur_sec) if dur_sec else "--:--",
                        "duration_seconds": dur_sec,
                        "thumbnail": thumb,
                        "stream_url": stream_url,
                        "quality": best_quality,
                        "source": "jiosaavn",
                    }
                )
            if results:
                return results
        except Exception:
            continue
    return []


@app.get("/spotifry/search")
def spotifry_search(
    q: str = Query(..., min_length=1),
    source: str = Query("all", pattern="^(all|yt|jiosaavn)$"),
):
    query = q.strip()
    if not query:
        return {"results": []}

    combined: list[dict] = []
    jiosaavn_results: list[dict] = []
    yt_results: list[dict] = []

    if source in ("all", "jiosaavn"):
        jiosaavn_results = _fetch_jiosaavn_songs(query, limit=10)

    if source in ("all", "yt"):
        try:
            yt_resp = search_songs(query)
            for item in yt_resp.get("results", []):
                yt_results.append(
                    {
                        **item,
                        "quality": "OPUS",
                        "source": "lastwave",
                    }
                )
        except Exception:
            pass

    # Priority: 320 kbps JioSaavn first, then YouTube Music OPUS
    combined.extend(jiosaavn_results)
    combined.extend(yt_results)

    return {
        "query": query,
        "source": source,
        "counts": {"jiosaavn": len(jiosaavn_results), "yt": len(yt_results)},
        "results": combined,
    }


@app.get("/spotifry/proxy-audio")
def spotifry_proxy_audio(request: Request, url: str = Query(..., min_length=1)):
    parsed = urlparse(url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(status_code=400, detail="Invalid stream URL")
    try:
        req_headers = {"User-Agent": "Mozilla/5.0"}
        range_hdr = request.headers.get("range")
        if range_hdr:
            req_headers["Range"] = range_hdr
        req = urllib.request.Request(url.strip(), headers=req_headers)
        resp = urllib.request.urlopen(req, timeout=15)
        status_code = getattr(resp, "status", 200)
        media_type = resp.headers.get("Content-Type", "audio/mp4")
        out_headers = {"Accept-Ranges": "bytes"}
        for hdr in ("Content-Range", "Content-Length"):
            val = resp.headers.get(hdr)
            if val:
                out_headers[hdr] = val

        def iter_chunks():
            try:
                while True:
                    chunk = resp.read(65536)
                    if not chunk:
                        break
                    yield chunk
            finally:
                resp.close()

        return StreamingResponse(
            iter_chunks(),
            status_code=status_code,
            media_type=media_type,
            headers=out_headers,
        )
    except Exception as exc:
        print(f"[ERROR] /spotifry/proxy-audio failed: {exc}", flush=True)
        traceback.print_exc(file=sys.stdout)
        sys.stdout.flush()
        raise HTTPException(status_code=502, detail=f"Proxy stream failed: {exc}") from exc


class PrefetchPayload(BaseModel):
    ids: list[str]


def _prefetch_worker(video_id: str):
    try:
        ensure_cached_audio_sync(video_id, retries=1)
    except Exception as exc:
        print(f"[WARN] Prefetch failed for {video_id}: {exc}", flush=True)
    finally:
        with PREFETCH_LOCK:
            PREFETCH_INFLIGHT.discard(video_id)


@app.post("/spotifry/prefetch")
def spotifry_prefetch(payload: PrefetchPayload):
    scheduled = []
    already_cached = []
    # Cap simultaneous prefetch requests to avoid memory/disk spikes on Render free tier
    for raw_id in (payload.ids or [])[:3]:
        vid = str(raw_id).strip()
        if not VIDEO_ID_PATTERN.match(vid):
            continue
        if find_cached_file(vid) is not None:
            already_cached.append(vid)
            continue
        with PREFETCH_LOCK:
            if vid in PREFETCH_INFLIGHT:
                continue
            PREFETCH_INFLIGHT.add(vid)
        t = threading.Thread(target=_prefetch_worker, args=(vid,), daemon=True)
        t.start()
        scheduled.append(vid)
    return {
        "status": "scheduled",
        "scheduled": scheduled,
        "already_cached": already_cached,
    }


def _parse_lrc(lrc_text: str) -> list[dict]:
    lines: list[dict] = []
    if not lrc_text:
        return lines
    for raw_line in lrc_text.splitlines():
        m = re.match(r"^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$", raw_line.strip())
        if not m:
            continue
        mins = int(m.group(1))
        secs = int(m.group(2))
        frac = m.group(3) or "0"
        ms = int(frac.ljust(3, "0")[:3])
        text = m.group(4).strip()
        if text:
            lines.append({"time": mins * 60 + secs + ms / 1000.0, "text": text})
    lines.sort(key=lambda x: x["time"])
    return lines


@app.get("/lyrics")
def get_synced_lyrics(
    title: str = Query(..., min_length=1),
    artist: str = Query(""),
    duration: Optional[float] = Query(None),
):
    import urllib.parse

    clean_title = re.sub(r"\(.*?\)|\[.*?\]", "", title).strip() or title.strip()
    clean_artist = artist.split(",")[0].strip() if artist else ""

    params = {"track_name": clean_title}
    if clean_artist:
        params["artist_name"] = clean_artist
    if duration and duration > 0:
        params["duration"] = str(int(round(duration)))

    data = None
    try:
        url = f"https://lrclib.net/api/get?{urllib.parse.urlencode(params)}"
        data = json.loads(fetch_url_text(url, timeout=6))
    except Exception:
        data = None

    # Fallback search if exact match missed
    if not isinstance(data, dict) or (not data.get("syncedLyrics") and not data.get("plainLyrics")):
        try:
            q_str = f"{clean_title} {clean_artist}".strip()
            s_url = f"https://lrclib.net/api/search?{urllib.parse.urlencode({'q': q_str})}"
            items = json.loads(fetch_url_text(s_url, timeout=6))
            if isinstance(items, list) and items:
                with_synced = [i for i in items if isinstance(i, dict) and i.get("syncedLyrics")]
                data = with_synced[0] if with_synced else items[0]
        except Exception:
            data = None

    if not isinstance(data, dict):
        return {"found": False, "synced": [], "plain": ""}

    synced = _parse_lrc(data.get("syncedLyrics") or "")
    plain = data.get("plainLyrics") or ""
    return {
        "found": bool(synced or plain),
        "title": data.get("trackName") or title,
        "artist": data.get("artistName") or artist,
        "synced": synced,
        "plain": plain,
    }


@app.post("/backup/export")
def export_backup(payload: dict):
    ts = time.strftime("%Y-%m-%d_%H-%M-%S")
    filename = f"VirtualDJ-Spotifry-Backup-{ts}.json"
    body = json.dumps(payload, indent=2)
    return Response(
        content=body,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


if __name__ == "__main__":
    import uvicorn

    parser = argparse.ArgumentParser(description="VirtualDJ + LastWave FastAPI backend")
    parser.add_argument("--host", default="127.0.0.1", help="Host interface to bind")
    parser.add_argument("--port", type=int, default=8000, help="Port to listen on")
    args = parser.parse_args()

    print(f"Starting VirtualDJ + LastWave backend on http://{args.host}:{args.port}")
    print(f"Cache directory: {CACHE_DIR}")
    uvicorn.run(app, host=args.host, port=args.port, log_level="info")
