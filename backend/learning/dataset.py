"""Training examples for the field classifier.

Each example is a field description (label, type, name, placeholder), the
profile attribute it asks for (FIELD_KEYS), and a group (fixture or site)
that keeps one form's fields on the same side of the train/eval split.

Sources, later ones winning for the same (group, label):
  seed      seed_labels.json, hand-written wordings (training only)
  fixture   tests/autofill/fixtures/*.labels.json, hand-labelled real forms
  correction the candidate's own corrections (corrections.py)
"""
import hashlib
import json
from pathlib import Path

from .corrections import FIELD_KEYS, load_corrections

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
FIXTURES = REPO / "tests" / "autofill" / "fixtures"
SEED = HERE / "seed_labels.json"

# The autofill harness's value types, as profile attributes.
HARNESS_TO_KEY = {k: k for k in FIELD_KEYS}
HARNESS_TO_KEY.update({"company": "current_company", "job_title": "current_title"})
# Field types the classifier is for: the text-like fields the extension's
# AI mapping looks at (choice and file fields are answered elsewhere).
TEXT_TYPES = {"text", "email", "tel", "url", "textarea", "search", "number", ""}

EVAL_SHARE = 0.25


def example(label, key, group, source, type_="text", name="", placeholder=""):
    return {"label": (label or "").strip()[:200], "type": type_ or "text", "name": name or "",
            "placeholder": placeholder or "", "key": key, "group": group, "source": source}


def seed_examples(path=SEED):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return [example(label, key, "seed", "seed") for key, labels in data.items() if key in FIELD_KEYS for label in labels]


def fixture_examples(fixtures_dir=FIXTURES):
    out = []
    for path in sorted(Path(fixtures_dir).glob("*.labels.json")):
        group = "fixture:" + path.name[: -len(".labels.json")]
        if group.startswith("fixture:zz_"):  # scratch captures
            continue
        for f in json.loads(path.read_text(encoding="utf-8")).get("fields", []):
            if (f.get("type") or "") not in TEXT_TYPES or not (f.get("label") or "").strip():
                continue
            keys = [HARNESS_TO_KEY[e] for e in f.get("expected", []) if e in HARNESS_TO_KEY]
            out.append(example(f["label"], keys[0] if keys else "other", group, "fixture",
                               f.get("type"), f.get("name"), f.get("placeholder")))
    return out


def correction_examples(corrections=None):
    rows = load_corrections() if corrections is None else corrections
    return [example(r["label"], r["to"], "site:" + (r.get("host") or "unknown"), "correction",
                    r.get("type"), r.get("name"), r.get("placeholder")) for r in rows]


def build(corrections=None, fixtures_dir=FIXTURES, seed_path=SEED):
    merged = {}
    for ex in seed_examples(seed_path) + fixture_examples(fixtures_dir) + correction_examples(corrections):
        merged[(ex["group"], ex["label"].lower())] = ex  # the latest correction wins
    return list(merged.values())


def is_eval_group(group):
    if group == "seed":
        return False
    digest = hashlib.sha1(group.encode("utf-8")).digest()
    return digest[0] / 256 < EVAL_SHARE


def split(examples):
    train = [e for e in examples if not is_eval_group(e["group"])]
    evaluation = [e for e in examples if is_eval_group(e["group"])]
    return train, evaluation


def to_tuning_record(ex):
    """One example for Gemini / Vertex AI supervised tuning (contents format)."""
    described = {k: ex[k] for k in ("label", "type", "name", "placeholder") if ex.get(k)}
    prompt = ("Which candidate profile attribute does this job application field ask for? "
              f"Answer with one of: {', '.join(FIELD_KEYS)}.\nField: {json.dumps(described, ensure_ascii=False)}")
    return {"contents": [{"role": "user", "parts": [{"text": prompt}]},
                         {"role": "model", "parts": [{"text": ex["key"]}]}]}


def export(examples, out_dir):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    train, evaluation = split(examples)
    for name, rows in (("train", train), ("eval", evaluation)):
        with open(out / f"field_mapping_{name}.jsonl", "w", encoding="utf-8") as f:
            for ex in rows:
                f.write(json.dumps(ex, ensure_ascii=False) + "\n")
        with open(out / f"gemini_tuning_{name}.jsonl", "w", encoding="utf-8") as f:
            for ex in rows:
                f.write(json.dumps(to_tuning_record(ex), ensure_ascii=False) + "\n")
    return {"train": len(train), "eval": len(evaluation), "dir": str(out)}
