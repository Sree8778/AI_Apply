"""Auto-fill accuracy harness for extension/content.js.

    python tests/autofill/run.py                    # score every fixture
    python tests/autofill/run.py --verbose          # also list every mistake
    python tests/autofill/run.py --update-baseline  # accept current scores
    python tests/autofill/run.py --check            # exit 1 if worse than baseline

How it works: each fixture (a saved ATS form, see capture.py) is opened
offline in headless Chromium, the real, unmodified content.js is injected
with a stubbed chrome.runtime, and an "autofill" message is sent with a
SENTINEL profile -- every value is unique (first name "Zfirst", company
"Zcompany0", ...), so reading a field back tells us exactly which profile
attribute content.js decided it was. That is compared with the hand-labelled
fixtures/<name>.labels.json.

All network requests are blocked, so the AI question-answering path never
runs: this measures the deterministic heuristic filler only.

Scoring, per field:
  correct     what was filled (or left empty) is one of the expected answers
  wrong_fill  a value was written that is NOT acceptable -- the worst outcome,
              wrong data in a real application
  missed      left empty although a profile value belonged there
"""
import argparse
import json
import pathlib
import re
import sys

from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
REPO = HERE.parent.parent
CONTENT_JS = REPO / "extension" / "content.js"
FIXTURES = HERE / "fixtures"
BASELINE = HERE / "baseline.json"

SENTINEL_PROFILE = {
    "personal": {
        "name": "Zfirst Zlast",
        "email": "zemail@harness.test",
        "phone": "5550001234",
        "linkedin": "https://linkedin.com/in/zlinkedin",
        "github": "https://github.com/zgithub",
        "website": "https://zwebsite.test",
        "location": "Zcity, Zstate",
        "username": "zuser",
    },
    "summary": "Zsummary of a seasoned engineer.",
    "work_history": [
        {"company": "Zcompany0", "role": "Ztitle0", "dates": "01/2020 - 05/2022"},
        {"company": "Zcompany1", "role": "Ztitle1", "dates": "06/2022 - Present"},
    ],
    "education": [{"institution": "Zschool0", "degree": "Zdegree0", "dates": "2019"}],
    "applicationDefaults": {"atsAccountPassword": "Zpassword9!"},
    # Smallest valid PDF ("%PDF-1.4 ... %%EOF"); its filename is the sentinel.
    "activeResumeId": "r1",
    "resumes": [{
        "id": "r1",
        "name": "Zresume.pdf",
        "pdfBase64": "JVBERi0xLjQKMSAwIG9iajw8L1R5cGUvQ2F0YWxvZz4+ZW5kb2JqCnRyYWlsZXI8PC9Sb290IDEgMCBSPj4KJSVFT0Y=",
    }],
}

EXACT_VALUES = {
    "Zfirst": "first_name",
    "Zlast": "last_name",
    "Zfirst Zlast": "full_name",
    "zemail@harness.test": "email",
    "5550001234": "phone",
    "https://linkedin.com/in/zlinkedin": "linkedin",
    "https://github.com/zgithub": "github",
    "zgithub": "github",  # handle, for fields that ask for a GitHub username
    "https://zwebsite.test": "website",
    "Zcity, Zstate": "location",
    "zuser": "username",
    "Zpassword9!": "password",
    "Zsummary of a seasoned engineer.": "summary",
    "Zschool0": "school",
    "Zdegree0": "degree",
    "Zcompany0": "company",
    "Zcompany1": "company",
    "Ztitle0": "job_title",
    "Ztitle1": "job_title",
    "01/2020": "start_date",
    "06/2022": "start_date",
    "05/2022": "end_date",
    "file:Zresume.pdf": "resume",
}

CHROME_STUB = """
window.chrome = {
  runtime: {
    id: "harness",
    getManifest: () => ({ version: "harness" }),
    onMessage: { addListener: (fn) => { window.__harnessListener = fn; } },
    sendMessage: () => {},
  },
  storage: { local: { get: (k, cb) => cb && cb({}), set: (o, cb) => cb && cb() } },
};
"""

READ_FIELDS_JS = """
() => {
  const roots = [document];
  for (let r = 0; r < roots.length; r++) {
    const w = document.createTreeWalker(roots[r], NodeFilter.SHOW_ELEMENT);
    for (let n = w.nextNode(); n; n = w.nextNode()) if (n.shadowRoot) roots.push(n.shadowRoot);
  }
  return roots.flatMap((r) => Array.from(r.querySelectorAll('[data-harness-id]'))).map((el) => ({
  id: el.getAttribute('data-harness-id'),
  value: el.type === 'file'
    ? (el.files && el.files.length ? 'file:' + el.files[0].name : '')
    : (el.type === 'checkbox' || el.type === 'radio')
    ? (el.checked ? '__checked__' : '')
    : (el.value || '').toString().trim(),
  }));
}
"""


def value_to_type(value: str) -> str:
    if not value:
        return "none"
    if value == "__checked__":
        return "checked"
    if value in EXACT_VALUES:
        return EXACT_VALUES[value]
    if re.fullmatch(r"\+\d{1,4} 5550001234", value):  # dial code kept by the phone widget
        return "phone"
    if value.startswith("Dear Hiring Manager"):
        return "cover_letter"
    return "other:" + value[:40]


def run_fixture(browser, name: str) -> dict:
    labels = json.loads((FIXTURES / f"{name}.labels.json").read_text(encoding="utf-8"))
    expected = {f["id"]: f for f in labels["fields"]}

    page = browser.new_page(viewport={"width": 1280, "height": 2000})
    ai_mock = labels.get("ai_mock")  # normalised label -> key: stands in for the AI
    map_requests = []

    def route(r):
        url = r.request.url
        if url.startswith(("file:", "data:")):
            return r.continue_()
        if ai_mock is not None and url.endswith("/api/map-dom"):
            body = r.request.post_data or ""
            map_requests.append(body)
            fields = json.loads(body).get("fields", [])
            norm = lambda t: re.sub(r"\s+", " ", re.sub(r"[*✱:]+", " ", t.lower())).strip()
            mappings = {f["id"]: ai_mock.get(norm(f["label"]), "other") for f in fields}
            return r.fulfill(status=200, content_type="application/json", body=json.dumps({"mappings": mappings}))
        if ai_mock is not None and url.endswith("/api/solve-questions"):
            return r.fulfill(status=200, content_type="application/json", body='{"answers": []}')
        return r.abort()

    page.route("**/*", route)
    page.add_init_script(CHROME_STUB)
    page.goto((FIXTURES / f"{name}.html").resolve().as_uri(), wait_until="domcontentloaded")
    # Values already on the page before autofill (a pre-ticked cookie box, a
    # "+1" dial-code prefix) are the page's, not content.js's: only score what
    # content.js actually changed.
    before = {f["id"]: f["value"] for f in page.evaluate(READ_FIELDS_JS)}
    page.add_script_tag(path=str(CONTENT_JS))
    page.evaluate(
        """([profile, apiKey]) => new Promise((resolve) => {
             window.__harnessListener({ action: 'autofill', profile, apiKey }, {}, resolve);
             setTimeout(resolve, 8000);
           })""",
        [SENTINEL_PROFILE, "harness-key" if ai_mock is not None else None],
    )
    actual = page.evaluate(READ_FIELDS_JS)
    page.close()

    # Privacy: the mapping request may describe fields, never carry profile data.
    leaked = sorted({v for body in map_requests for v in EXACT_VALUES if len(v) > 4 and v in body})
    if leaked:
        raise AssertionError(f"{name}: candidate data sent to /api/map-dom: {leaked}")
    for a in actual:
        if a["value"] == before.get(a["id"]):
            a["value"] = ""

    result = {"correct": 0, "wrong_fill": 0, "missed": 0, "must_fill": 0, "fields": len(actual), "mistakes": []}
    for a in actual:
        exp = expected[a["id"]]
        want = exp["expected"]
        got = value_to_type(a["value"])
        if "none" not in want:
            result["must_fill"] += 1
        if got in want:
            result["correct"] += 1
            continue
        kind = "missed" if got == "none" else "wrong_fill"
        result[kind] += 1
        result["mistakes"].append(
            {"kind": kind, "field": a["id"], "label": exp["label"][:70], "expected": want, "got": got}
        )
    return result


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--verbose", "-v", action="store_true")
    ap.add_argument("--update-baseline", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("only", nargs="*", help="fixture names to run (default: all)")
    args = ap.parse_args()

    names = args.only or sorted(p.name[: -len(".labels.json")] for p in FIXTURES.glob("*.labels.json"))
    results = {}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for n in names:
            results[n] = run_fixture(browser, n)
        browser.close()

    print(f"{'fixture':26} {'fields':>6} {'correct':>8} {'wrong':>6} {'missed':>7}")
    tot = {"fields": 0, "correct": 0, "wrong_fill": 0, "missed": 0, "must_fill": 0}
    for n, r in results.items():
        print(f"{n:26} {r['fields']:>6} {r['correct']:>8} {r['wrong_fill']:>6} {r['missed']:>7}")
        for k in tot:
            tot[k] += r[k]
        if args.verbose:
            for m in r["mistakes"]:
                print(f"    {m['kind']:10} {m['field']:>4} got={m['got']:<14} want={'/'.join(m['expected']):<20} {m['label']!r}")
    acc = tot["correct"] / max(tot["fields"], 1)
    recall = (tot["must_fill"] - tot["missed"]) / max(tot["must_fill"], 1)
    print(f"{'TOTAL':26} {tot['fields']:>6} {tot['correct']:>8} {tot['wrong_fill']:>6} {tot['missed']:>7}")
    print(f"\naccuracy {acc:.1%}   wrong fills {tot['wrong_fill']}   must-fill recall {recall:.1%}")

    summary = {n: {k: r[k] for k in ("correct", "wrong_fill", "missed")} for n, r in results.items()}
    if args.update_baseline:
        BASELINE.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
        print(f"baseline written: {BASELINE}")
    if args.check:
        base = json.loads(BASELINE.read_text(encoding="utf-8"))
        regressions = [
            f"{n}: wrong {base[n]['wrong_fill']}->{s['wrong_fill']}, correct {base[n]['correct']}->{s['correct']}"
            for n, s in summary.items()
            if n in base and (s["wrong_fill"] > base[n]["wrong_fill"] or s["correct"] < base[n]["correct"])
        ]
        if regressions:
            print("\nREGRESSIONS vs baseline:\n  " + "\n  ".join(regressions))
            return 1
        print("\nno regressions vs baseline")
    return 0


if __name__ == "__main__":
    sys.exit(main())
