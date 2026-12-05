"""Turn a form saved with the extension's "Save this form as a test case"
button into a harness fixture.

    python tests/autofill/import_capture.py <ezmatch_form_*.json> <name>

Use it for forms capture.py cannot reach: behind a login (Workday, iCIMS
candidate portals) or a CAPTCHA (SmartRecruiters). The bundle is already
sanitised by the extension (field values stripped, the user's profile
strings redacted), but read the HTML once before committing it.

Writes fixtures/<name>.html and a draft fixtures/<name>.labels.json with
"expected": null on every field, to be filled in by hand (see README.md).
"""
import argparse
import json
import pathlib
import re
import sys

FIXTURES = pathlib.Path(__file__).parent / "fixtures"
FORMAT = "ezmatch-form-capture/1"


def import_bundle(bundle_path: pathlib.Path, name: str, force: bool = False) -> int:
    if not re.fullmatch(r"[a-z0-9_]+", name):
        sys.exit("name: lowercase letters, digits and underscores only (e.g. workday_acme)")
    bundle = json.loads(bundle_path.read_text(encoding="utf-8"))
    if bundle.get("format") != FORMAT:
        sys.exit(f"{bundle_path} is not an EzMatch form capture ({FORMAT})")
    html_out = FIXTURES / f"{name}.html"
    labels_out = FIXTURES / f"{name}.labels.json"
    if not force and (html_out.exists() or labels_out.exists()):
        sys.exit(f"fixture {name!r} already exists (use --force to overwrite)")

    fields = bundle["fields"]
    if not fields:
        sys.exit("the capture has no fields")
    if not all(f'data-harness-id="{f["id"]}"' in bundle["html"] for f in fields):
        sys.exit("the capture's HTML is missing some field tags; capture again")

    FIXTURES.mkdir(parents=True, exist_ok=True)
    html_out.write_text(bundle["html"], encoding="utf-8")
    labels = {"source_url": bundle.get("source_url", ""), "captured_with": "extension", "fields": fields}
    labels_out.write_text(json.dumps(labels, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"{name}: {len(fields)} fields -> {html_out}")
    print(f"next: set \"expected\" on every field in {labels_out}")
    return len(fields)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("bundle", type=pathlib.Path)
    ap.add_argument("name")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    import_bundle(a.bundle, a.name, a.force)
