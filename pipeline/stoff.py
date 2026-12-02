"""Read-only access to lesson material (Stoff) and the Obsidian vault.

Everything here reads local folders that live outside the repository:

* ``stoff_dir``  – the lesson pipeline output, ``<stoff_dir>/<Fach>/<YYYY-MM-DD>/`` with
  ``zusammenfassung.md``, ``themen.json``, ``quiz.md`` and ``fragen.md``;
  ``<stoff_dir>/_tools/faecher.json`` is the single source for subjects and colours.
* ``vault_dir``  – an Obsidian vault, browsed as a tree of Markdown notes and images.

Paths come from ``pipeline/config.local.json`` (ignored by Git) or the environment
(``FB_STOFF_DIR``, ``FB_VAULT_DIR``). Nothing is written and nothing is executed.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
CONFIG = HERE / "config.local.json"
MAX_NOTE_BYTES = 2 * 1024 * 1024
MAX_RAW_BYTES = 25 * 1024 * 1024
NOTE_EXT = {".md"}
IMAGE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
               ".webp": "image/webp", ".pdf": "application/pdf"}
DATE_DIR = re.compile(r"^\d{4}-\d{2}-\d{2}")

# Default subjects (HTBLuVA Salzburg, first year). ``faecher.json`` in the lesson folder overrides this.
DEFAULT_FAECHER = [
    {"name": "Mathe", "kuerzel": "AM", "titel": "Angewandte Mathematik", "farbe": "#1E88E5", "emoji": "📐"},
    {"name": "NW", "kuerzel": "NW", "titel": "Naturwissenschaften (Physik)", "farbe": "#43A047", "emoji": "🔬"},
    {"name": "DIC", "kuerzel": "DIC", "titel": "Digitaltechnik", "farbe": "#8E24AA", "emoji": "🔢"},
    {"name": "HWE", "kuerzel": "HWE", "titel": "Hardwareentwicklung", "farbe": "#FB8C00", "emoji": "⚡"},
    {"name": "FSST", "kuerzel": "FSST", "titel": "Fachspezifische Softwaretechnik", "farbe": "#00ACC1", "emoji": "💻"},
    {"name": "Werkstätte", "kuerzel": "WS", "titel": "Werkstätte", "farbe": "#757575", "emoji": "🛠️"},
    {"name": "Deutsch", "kuerzel": "D", "titel": "Deutsch", "farbe": "#FDD835", "emoji": "📖"},
    {"name": "Englisch", "kuerzel": "E", "titel": "Englisch", "farbe": "#E53935", "emoji": "🇬🇧"},
    {"name": "GW", "kuerzel": "GW", "titel": "Geografie und Wirtschaft", "farbe": "#8D6E63", "emoji": "🌍"},
    {"name": "Ethik", "kuerzel": "ETH", "titel": "Ethik", "farbe": "#EC407A", "emoji": "🤔"},
]


def _config() -> dict:
    try:
        value = json.loads(CONFIG.read_text(encoding="utf-8")) if CONFIG.exists() else {}
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError):
        return {}


def stoff_dir() -> Path:
    value = os.environ.get("FB_STOFF_DIR") or _config().get("stoff_dir") or str(Path.home() / "Workforce" / "lernen")
    return Path(value).expanduser()


def vault_dir() -> Path:
    value = os.environ.get("FB_VAULT_DIR") or _config().get("vault_dir") or str(Path.home() / "OneDrive - HTBLuVA Salzburg" / "HTL" / "Obsidian")
    return Path(value).expanduser()


def subject_id(name: str) -> str:
    """Stable id per subject name: Elo and flashcard progress hang on it."""
    return "local-" + hashlib.sha256(name.encode()).hexdigest()[:12]


def faecher() -> list[dict]:
    """Subjects with colours. ``faecher.json`` may be a list or ``{"faecher": [...]}``."""
    path = stoff_dir() / "_tools" / "faecher.json"
    values = DEFAULT_FAECHER
    try:
        if path.is_file() and path.stat().st_size < 256 * 1024:
            loaded = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                loaded = loaded.get("faecher")
            if isinstance(loaded, list) and loaded:
                values = loaded
    except (OSError, ValueError):
        pass
    out = []
    for item in values:
        if not isinstance(item, dict) or not isinstance(item.get("name"), str) or not item["name"].strip():
            continue
        farbe = item.get("farbe") if re.fullmatch(r"#[0-9a-fA-F]{6}", str(item.get("farbe", ""))) else "#2f5d8a"
        out.append({"name": item["name"].strip(), "kuerzel": str(item.get("kuerzel") or item["name"])[:12],
                    "titel": str(item.get("titel") or item["name"])[:120], "farbe": farbe,
                    "emoji": str(item.get("emoji") or "")[:8], "id": subject_id(item["name"].strip())})
    return out


def match_subject(name: str, subjects: list[dict]) -> dict | None:
    """Find the subject a lesson/job belongs to: exact name, then short label or title, case-insensitive."""
    key = name.strip().lower()
    for s in subjects:
        if s["name"].lower() == key:
            return s
    for s in subjects:
        if s["kuerzel"].lower() == key or s["titel"].lower() == key:
            return s
    return None


def _read_text(path: Path, limit=MAX_NOTE_BYTES) -> str:
    if not path.is_file() or path.stat().st_size > limit:
        return ""
    return path.read_text(encoding="utf-8-sig", errors="replace")


def _title(markdown: str, fallback: str) -> str:
    m = re.search(r"^#\s+(.+)$", markdown, re.M)
    return m.group(1).strip() if m else fallback


def _list_items(markdown: str) -> list[str]:
    return [re.sub(r"^\s*-\s*(\[[ x]\]\s*)?", "", line).strip() for line in markdown.splitlines() if re.match(r"^\s*-\s+\S", line)]


def _themen(path: Path) -> list[dict]:
    try:
        raw = json.loads(_read_text(path) or "[]")
    except ValueError:
        return []
    out = []
    for i, t in enumerate(raw if isinstance(raw, list) else [], 1):
        if not isinstance(t, dict) or not isinstance(t.get("titel"), str):
            continue
        out.append({"nr": i, "titel": t["titel"][:200], "erklaerung": str(t.get("erklaerung") or "")[:20000],
                    "beispiel": str(t.get("beispiel") or "")[:20000],
                    "karten": [str(k)[:120] for k in (t.get("karten") or []) if isinstance(k, (str, int))][:200]})
    return out


def lessons(subjects: list[dict] | None = None) -> list[dict]:
    """All lessons below ``stoff_dir`` grouped by subject; folders starting with ``_`` are tooling."""
    subjects = subjects if subjects is not None else faecher()
    root = stoff_dir()
    out = {}
    if not root.is_dir():
        return []
    for fach_dir in sorted(root.iterdir()):
        if not fach_dir.is_dir() or fach_dir.name.startswith((".", "_")):
            continue
        subject = match_subject(fach_dir.name, subjects) or {"name": fach_dir.name, "id": subject_id(fach_dir.name)}
        stunden = []
        for lesson_dir in sorted(fach_dir.iterdir()):
            if not lesson_dir.is_dir() or not DATE_DIR.match(lesson_dir.name):
                continue
            summary = _read_text(lesson_dir / "zusammenfassung.md")
            themen = _themen(lesson_dir / "themen.json")
            if not summary and not themen:
                continue
            datum = lesson_dir.name[:10]
            stunden.append({
                "datum": datum, "ordner": lesson_dir.name,
                "titel": re.sub(r"^\d{4}-\d{2}-\d{2}\s+\S+\s+[–-]\s+", "", _title(summary, lesson_dir.name)),
                "zusammenfassung": summary, "themen": themen,
                "uebungen": _read_text(lesson_dir / "quiz.md"),
                "fragen": _list_items(_read_text(lesson_dir / "fragen.md")),
                "transkript": (lesson_dir / "transcript.md").is_file(),
            })
        if stunden:
            out.setdefault(subject["id"], {"id": subject["id"], "name": subject["name"], "stunden": []})["stunden"].extend(stunden)
    return list(out.values())


def transcript(fach: str, ordner: str) -> str:
    """Transcript text of one lesson folder; names are validated as plain folder names."""
    if not re.fullmatch(r"[^/\\\x00-\x1f.][^/\\\x00-\x1f]{0,120}", fach) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}[^/\\\x00-\x1f]{0,80}", ordner):
        raise ValueError("Unknown lesson.")
    path = stoff_dir() / fach / ordner / "transcript.md"
    text = _read_text(path, 8 * 1024 * 1024)
    if not text:
        raise ValueError("No transcript for this lesson.")
    return text


# ---------- Obsidian vault ----------

def vault_path(relative: str) -> Path:
    """Resolve a vault-relative path and refuse anything outside the vault or hidden."""
    root = vault_dir()
    if not root.is_dir():
        raise ValueError("The Obsidian vault folder was not found.")
    if not isinstance(relative, str) or len(relative) > 1024 or "\\" in relative or "\x00" in relative:
        raise ValueError("Invalid note path.")
    parts = [p for p in relative.split("/") if p not in ("", ".")]
    if any(p == ".." or p.startswith(".") for p in parts):
        raise ValueError("Invalid note path.")
    candidate = root.joinpath(*parts) if parts else root
    try:
        resolved = candidate.resolve(strict=True)
        root_resolved = root.resolve(strict=True)
        resolved.relative_to(root_resolved)
    except (OSError, ValueError):
        raise ValueError("Note not found.") from None
    return resolved


def vault_tree() -> dict:
    """Folders and notes of the vault plus an index for wikilink resolution."""
    root = vault_dir()
    if not root.is_dir():
        return {"available": False, "root": str(root), "tree": [], "index": {}}
    index: dict[str, str] = {}
    count = [0]

    def walk(folder: Path, rel: str) -> list[dict]:
        items = []
        try:
            entries = sorted(folder.iterdir(), key=lambda p: (p.is_file(), p.name.lower()))
        except OSError:
            return items
        for entry in entries:
            if entry.name.startswith(".") or count[0] > 5000:
                continue
            path = (rel + "/" if rel else "") + entry.name
            if entry.is_dir():
                children = walk(entry, path)
                items.append({"name": entry.name, "path": path, "ordner": True, "kinder": children})
            elif entry.suffix.lower() in NOTE_EXT or entry.suffix.lower() in IMAGE_TYPES:
                count[0] += 1
                items.append({"name": entry.name, "path": path, "ordner": False})
                key = entry.stem.lower() if entry.suffix.lower() in NOTE_EXT else entry.name.lower()
                # Obsidian resolves a bare [[Name]] to the shortest matching path.
                if key not in index or len(path) < len(index[key]):
                    index[key] = path
        return items

    tree = walk(root, "")
    return {"available": True, "root": str(root), "tree": tree, "index": index}


def _frontmatter(text: str) -> tuple[dict, str]:
    """Minimal YAML front matter: scalars and inline/indented lists. Unknown shapes stay strings."""
    if not text.startswith("---"):
        return {}, text
    end = re.search(r"^---\s*$", text[3:], re.M)
    if not end:
        return {}, text
    head, body = text[3:3 + end.start()], text[3 + end.end():].lstrip("\n")
    meta: dict = {}
    key = None
    for line in head.splitlines():
        if re.match(r"^\s+-\s+", line) and key:
            meta.setdefault(key, [])
            if isinstance(meta[key], list):
                meta[key].append(line.split("-", 1)[1].strip().strip('"\''))
            continue
        m = re.match(r"^([\w\-]+):\s*(.*)$", line)
        if not m:
            continue
        key, value = m.group(1), m.group(2).strip()
        if value.startswith("[") and value.endswith("]"):
            meta[key] = [v.strip().strip('"\'') for v in value[1:-1].split(",") if v.strip()]
        elif value == "":
            meta[key] = []
        else:
            meta[key] = value.strip('"\'')
    return meta, body


def vault_note(relative: str) -> dict:
    path = vault_path(relative)
    if path.suffix.lower() not in NOTE_EXT or not path.is_file():
        raise ValueError("Not a note.")
    if path.stat().st_size > MAX_NOTE_BYTES:
        raise ValueError("Note is larger than 2 MB.")
    meta, body = _frontmatter(path.read_text(encoding="utf-8-sig", errors="replace"))
    return {"path": relative, "name": path.stem, "ordner": relative.rsplit("/", 1)[0] if "/" in relative else "",
            "frontmatter": meta, "markdown": body, "geaendert": int(path.stat().st_mtime)}


def vault_raw(relative: str) -> tuple[bytes, str]:
    path = vault_path(relative)
    mime = IMAGE_TYPES.get(path.suffix.lower())
    if not mime or not path.is_file():
        raise ValueError("Not an image or PDF.")
    if path.stat().st_size > MAX_RAW_BYTES:
        raise ValueError("File is larger than 25 MB.")
    return path.read_bytes(), mime


def obsidian_uri(relative: str) -> str:
    """``obsidian://open`` link for the vault; the vault name is its folder name."""
    from urllib.parse import quote
    return "obsidian://open?vault=" + quote(vault_dir().name) + "&file=" + quote(relative.rsplit(".md", 1)[0] if relative.endswith(".md") else relative)
