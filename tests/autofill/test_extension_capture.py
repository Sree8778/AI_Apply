"""The extension's "Save this form as a test case" snapshot.

    python -m unittest discover -s tests/autofill -p "test_*.py"

Opens the live web-component form in sources/, types a candidate's details
into it, takes the snapshot with the real content.js, and checks that
nothing typed is carried, that the bundle imports, and that the imported
fixture scores the same as the capture.py fixture of the same page.
"""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))

import import_capture  # noqa: E402
import run  # noqa: E402

SOURCE = HERE / "sources" / "custom_shadow_dom.src.html"
TYPED = {"First name": "Qwertyna", "Email address": "qwertyna@private.test",
         "Phone number": "7778889999", "How did you hear about us?": "Qsecretreferrer"}


class ExtensionCaptureTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1280, "height": 2000})
            page.add_init_script(run.CHROME_STUB)
            page.goto(SOURCE.resolve().as_uri(), wait_until="load")
            # Playwright's CSS selectors pierce open shadow roots.
            page.get_by_label("First name").fill(TYPED["First name"])
            page.locator("ez-bare[type=email] input").fill(TYPED["Email address"])
            page.locator("ez-bare[type=tel] input").fill(TYPED["Phone number"])
            page.get_by_label("How did you hear about us?").fill(TYPED["How did you hear about us?"])
            # React-style controlled inputs mirror the value into the HTML
            # attribute, which serialisation WOULD carry: that is the real risk.
            page.evaluate("""() => document.querySelectorAll('ez-text, ez-bare').forEach((e) => {
              const i = e.shadowRoot.querySelector('input');
              if (i.value) i.setAttribute('value', i.value);
            })""")
            page.get_by_label("Will you now or in the future require visa sponsorship?").select_option("No")
            page.add_script_tag(path=str(run.CONTENT_JS))
            cls.bundle = page.evaluate("window.__ezmatchCaptureForm()")
            cls.live_values = page.evaluate(
                "Array.from(document.querySelectorAll('ez-text, ez-bare')).map(e => e.shadowRoot.querySelector('input').value)"
            )
            cls.leftover_tags = page.evaluate("document.querySelectorAll('[data-harness-id]').length")
            browser.close()

    def test_nothing_typed_is_carried(self):
        blob = json.dumps(self.bundle)
        for value in TYPED.values():
            self.assertNotIn(value, blob)
        self.assertNotIn("selected", self.bundle["html"].split("<select", 1)[1].split("</select>")[0])

    def test_live_page_is_left_as_it_was(self):
        self.assertIn("Qwertyna", self.live_values)
        self.assertEqual(self.leftover_tags, 0)

    def test_scripts_and_handlers_are_dropped(self):
        html = self.bundle["html"].lower()
        self.assertNotIn("<script", html)
        self.assertNotIn("onsubmit", html)
        self.assertIn('shadowrootmode="open"', html)

    def test_fields_and_labels(self):
        labels = {f["label"] for f in self.bundle["fields"]}
        self.assertEqual(len(self.bundle["fields"]), 10)
        self.assertTrue({"First name", "Email address", "LinkedIn profile", "Resume/CV"} <= labels)
        self.assertEqual(self.bundle["source_url"], SOURCE.resolve().as_uri())

    def test_imported_fixture_scores_like_capture_py(self):
        tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, tmp)
        bundle_file = tmp / "bundle.json"
        bundle_file.write_text(json.dumps(self.bundle), encoding="utf-8")
        name = "zz_extension_capture_test"
        self.addCleanup(lambda: [(run.FIXTURES / f"{name}{s}").unlink(missing_ok=True)
                                 for s in (".html", ".labels.json")])
        import_capture.import_bundle(bundle_file, name)

        # Reuse the hand labels of the capture.py fixture, matched by label.
        ref = json.loads((run.FIXTURES / "custom_shadow_dom.labels.json").read_text(encoding="utf-8"))
        want = {f["label"]: f["expected"] for f in ref["fields"]}
        labels_file = run.FIXTURES / f"{name}.labels.json"
        labels = json.loads(labels_file.read_text(encoding="utf-8"))
        for f in labels["fields"]:
            f["expected"] = want[f["label"]]
        labels_file.write_text(json.dumps(labels), encoding="utf-8")

        with sync_playwright() as p:
            browser = p.chromium.launch()
            result = run.run_fixture(browser, name)
            browser.close()
        self.assertEqual(result["mistakes"], [])
        self.assertEqual(result["correct"], 10)


if __name__ == "__main__":
    unittest.main()
