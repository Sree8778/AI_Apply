"""Snapshot a live ATS application form into an offline test fixture.

    python tests/autofill/capture.py <name> <url> [--click "Apply"]

Writes:
  fixtures/<name>.html         rendered DOM, scripts removed, CSS inlined,
                               every field tagged with data-harness-id
  fixtures/<name>.labels.json  one entry per field with its visible label and
                               "expected": null, to be filled in by hand
                               (see README.md for the label vocabulary)

The snapshot is static on purpose: the harness tests how content.js
CLASSIFIES and FILLS fields given the page's DOM, which is fully captured.
It does not test the site's own JavaScript (validation, react-select menus).
"""
import argparse
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

FIXTURES = pathlib.Path(__file__).parent / "fixtures"

# Runs in the page: tags fields and returns a description of each one.
DESCRIBE_FIELDS_JS = r"""
() => {
  const out = [];
  let i = 0;
  const visibleText = (n) => (n && n.innerText || "").replace(/\s+/g, " ").trim();
  for (const el of document.querySelectorAll("input, textarea, select")) {
    if (["hidden", "submit", "button", "image", "reset"].includes(el.type)) continue;
    const hid = "f" + (i++);
    el.setAttribute("data-harness-id", hid);
    let label = (el.labels && el.labels[0]) ? visibleText(el.labels[0]) : "";
    if (!label) label = el.getAttribute("aria-label") || "";
    if (!label) {
      // Closest ancestor with a short, real piece of text.
      let n = el.parentElement;
      for (let k = 0; k < 5 && n; k++, n = n.parentElement) {
        const t = visibleText(n);
        if (t.length >= 2 && t.length <= 200) { label = t; break; }
      }
    }
    out.push({
      id: hid,
      tag: el.tagName.toLowerCase(),
      type: el.type || "",
      name: el.name || "",
      html_id: el.id || "",
      placeholder: el.placeholder || "",
      label: label.slice(0, 200),
      options: el.tagName === "SELECT"
        ? Array.from(el.options).slice(0, 6).map((o) => o.text.trim())
        : undefined,
      expected: null,
    });
  }
  return out;
}
"""


def capture(name: str, url: str, click: str | None, wait_ms: int) -> None:
    FIXTURES.mkdir(parents=True, exist_ok=True)
    css_chunks: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 2000})

        def keep_css(resp):
            try:
                if resp.request.resource_type == "stylesheet" and resp.ok:
                    css_chunks.append(resp.text())
            except Exception:
                pass

        page.on("response", keep_css)
        page.goto(url, wait_until="networkidle", timeout=60000)
        if click:
            page.get_by_text(click, exact=False).first.click()
            page.wait_for_load_state("networkidle")
        page.wait_for_timeout(wait_ms)

        fields = page.evaluate(DESCRIBE_FIELDS_JS)
        if not fields:
            sys.exit(f"No form fields found at {url} -- nothing captured.")

        html = page.evaluate(
            """(css) => {
              const doc = document.documentElement.cloneNode(true);
              doc.querySelectorAll('script, noscript, iframe, link[rel="stylesheet"], link[rel="preload"]')
                 .forEach((n) => n.remove());
              const style = document.createElement('style');
              style.textContent = css;
              doc.querySelector('head').appendChild(style);
              return '<!DOCTYPE html>\\n' + doc.outerHTML;
            }""",
            "\n".join(css_chunks),
        )
        browser.close()

    (FIXTURES / f"{name}.html").write_text(html, encoding="utf-8")
    labels = {"source_url": url, "fields": fields}
    (FIXTURES / f"{name}.labels.json").write_text(
        json.dumps(labels, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"{name}: {len(fields)} fields -> {FIXTURES / name}.html")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("name")
    ap.add_argument("url")
    ap.add_argument("--click", help="text of a button to click first (e.g. 'Apply')")
    ap.add_argument("--wait", type=int, default=1500, help="extra ms to let the form render")
    a = ap.parse_args()
    capture(a.name, a.url, a.click, a.wait)
