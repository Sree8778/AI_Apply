"""Corrections from the extension: which profile attribute a field label
really wanted, learned from what the candidate changed. Only the label,
the field's type/name/placeholder, the site and attribute names are kept."""
import json
import os
import threading
from pathlib import Path

DATA_DIR = Path(os.environ.get("EZMATCH_LEARNING_DIR") or Path(__file__).resolve().parent.parent / "data" / "learning")
CORRECTIONS_FILE = "field_corrections.jsonl"
MAX_PER_REQUEST = 500
_lock = threading.Lock()

FIELD_KEYS = [
    "first_name", "last_name", "full_name", "email", "phone", "linkedin",
    "github", "website", "location", "current_company", "current_title",
    "school", "degree", "summary", "other",
]


def _clean(record):
    if not isinstance(record, dict):
        return None
    to = record.get("to")
    frm = record.get("from")
    label = str(record.get("label") or "").strip()
    if to not in FIELD_KEYS or not label or (frm is not None and frm not in FIELD_KEYS):
        return None
    return {
        "label": label[:200],
        "type": str(record.get("type") or "")[:20],
        "name": str(record.get("name") or "")[:80],
        "placeholder": str(record.get("placeholder") or "")[:80],
        "host": str(record.get("host") or "")[:120],
        "from": frm,
        "to": to,
        "at": str(record.get("at") or "")[:40],
    }


def add_corrections(records, data_dir=None):
    """Validates and appends; returns how many were kept."""
    rows = [r for r in (_clean(x) for x in (records or [])[:MAX_PER_REQUEST]) if r]
    if not rows:
        return 0
    path = Path(data_dir or DATA_DIR)
    path.mkdir(parents=True, exist_ok=True)
    with _lock, open(path / CORRECTIONS_FILE, "a", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    return len(rows)


def load_corrections(data_dir=None):
    path = Path(data_dir or DATA_DIR) / CORRECTIONS_FILE
    if not path.exists():
        return []
    out = []
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            row = _clean(json.loads(line))
        except ValueError:
            continue
        if row:
            out.append(row)
    return out
