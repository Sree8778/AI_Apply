"""Multi-step applications: advanceSteps() in content.js.

    python -m unittest discover -s tests/autofill -p "test_*.py"

widgets/wizard_spa.html is a Workday-style single-page wizard;
widgets/wizard_pages/ is three pages joined by real form submissions. As
in Chrome, content.js is injected on every page load, and the extension
storage (chrome.storage.local) persists across loads; here it is backed by
the test page's sessionStorage.
"""
import copy
import json
import sys
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))

import run  # noqa: E402

WIDGETS = HERE / "widgets"

PROFILE = copy.deepcopy(run.SENTINEL_PROFILE)
PROFILE["applicationDefaults"].update({
    "workAuthorization": {"authorizedToWork": "Yes", "needsSponsorship": "No"},
})

# chrome.* for a content script, with storage that survives page loads.
PERSISTENT_CHROME = """
(() => {
  const KEY = "__ezmatch_test_storage";
  const read = () => JSON.parse(sessionStorage.getItem(KEY) || "{}");
  window.chrome = {
    runtime: {
      id: "harness", getManifest: () => ({ version: "harness" }),
      onMessage: { addListener: (fn) => { window.__harnessListener = fn; } },
      sendMessage: () => {},
    },
    storage: { local: {
      get: (keys, cb) => { const all = read(); const out = {};
        (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in all) out[k] = all[k]; }); cb && cb(out); },
      set: (obj, cb) => { sessionStorage.setItem(KEY, JSON.stringify({ ...read(), ...obj })); cb && cb(); },
    } },
  };
})();
"""


def open_with_content_script(browser, url, storage=None):
    page = browser.new_page(viewport={"width": 1280, "height": 1400})
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith("file:") else r.abort())
    page.add_init_script(PERSISTENT_CHROME)
    if storage:
        page.add_init_script(f"if (!sessionStorage.getItem('__ezmatch_test_storage'))"
                             f" sessionStorage.setItem('__ezmatch_test_storage', {json.dumps(json.dumps(storage))});")
    # Like a content script: content.js runs once the page's DOM is ready.
    page.add_init_script("document.addEventListener('DOMContentLoaded', () => {\n"
                         + run.CONTENT_JS.read_text(encoding="utf-8") + "\n});")
    page.goto(url, wait_until="load")
    page.wait_for_function("() => typeof window.__harnessListener === 'function'")
    return page


def run_all_steps(page, profile):
    return page.evaluate(
        """(profile) => new Promise((resolve) => {
             window.__harnessListener({ action: 'autofillAllSteps', profile }, {}, resolve);
             setTimeout(() => resolve({ timeout: true }), 60000);
           })""", profile)


class SinglePageWizardTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def wizard(self, variant="", profile=PROFILE):
        url = (WIDGETS / "wizard_spa.html").resolve().as_uri() + (f"?variant={variant}" if variant else "")
        page = open_with_content_script(self.browser, url)
        self.addCleanup(page.close)
        result = run_all_steps(page, profile)
        state = page.evaluate("""() => ({ data: window.__wizardData, submitted: window.__submitted,
            addClicked: Boolean(window.__addClicked), progress: document.getElementById('progress').textContent,
            status: document.getElementById('ezmatch-verify-status')?.textContent || '' })""")
        return result, state

    def test_walks_every_step_and_stops_before_submit(self):
        result, state = self.wizard()
        self.assertEqual(result["status"], "ready_to_submit", result)
        self.assertEqual(result["stepsAdvanced"], 3)
        self.assertEqual(state["progress"], "Step 4 of 4")
        self.assertFalse(state["submitted"])          # never clicks the final Submit
        self.assertFalse(state["addClicked"])         # "Add" is not a Next button
        d = state["data"]
        self.assertEqual((d["first_name"], d["email"], d["phone"]), ("Zfirst", "zemail@harness.test", "5550001234"))
        # "Work Experience 1" follows profile order (the profile lists the older job first).
        self.assertEqual((d["job_title"], d["company"], d["school"]), ("Ztitle0", "Zcompany0", "Zschool0"))
        self.assertEqual((d["sponsor"], d["authorized"]), ("No", "Yes"))
        self.assertEqual(d["source"], "")             # no saved answer: left alone
        self.assertIn("click Submit yourself", state["status"])

    def test_stops_on_a_required_field_it_cannot_answer(self):
        result, state = self.wizard("salary")
        self.assertEqual(result["status"], "needs_input", result)
        self.assertEqual(result["stepsAdvanced"], 1)
        self.assertEqual(state["progress"], "Step 2 of 4")
        self.assertTrue(any("salary" in f.lower() for f in result["fields"]), result["fields"])
        self.assertIn("Desired salary", state["status"])

    def test_stops_on_the_sites_own_validation_errors(self):
        profile = copy.deepcopy(PROFILE)
        profile["applicationDefaults"]["workAuthorization"].pop("needsSponsorship")
        result, state = self.wizard("nosponsor", profile)
        self.assertEqual(result["status"], "errors", result)
        self.assertEqual(state["progress"], "Step 3 of 4")
        self.assertIn("sponsor", " ".join(result["errors"]))
        self.assertFalse(state["submitted"])


class PageLoadWizardTest(unittest.TestCase):
    def test_continues_across_page_loads_and_stops_before_submit(self):
        with sync_playwright() as p:
            browser = p.chromium.launch()
            # The popup has synced the profile into extension storage.
            page = open_with_content_script(browser, (WIDGETS / "wizard_pages" / "page1.html").resolve().as_uri(),
                                            storage={"userProfile": PROFILE})
            page.evaluate("""(profile) => { window.__harnessListener(
                { action: 'autofillAllSteps', profile }, {}, () => {}); }""", PROFILE)
            page.wait_for_url("**/page3.html*", timeout=30000)
            page.wait_for_function("() => /Last step/.test(document.getElementById('ezmatch-verify-status')?.textContent || '')",
                                   timeout=30000)
            url = page.url
            state = page.evaluate("""() => ({ submitted: Boolean(window.__submitted),
                confirmTicked: document.querySelector('input[name=confirm]').checked,
                status: document.getElementById('ezmatch-verify-status').textContent,
                marker: JSON.parse(sessionStorage.getItem('__ezmatch_test_storage') || '{}').ezmatch_step_run_v1 })""")
            browser.close()
        self.assertIn("company=Zcompany1", url)
        self.assertIn("title=Ztitle1", url)
        self.assertIn("first_name%3DZfirst", url)  # page 1's answers, carried through page 2
        self.assertFalse(state["submitted"])
        self.assertFalse(state["confirmTicked"])     # a confirmation box is the candidate's to tick
        self.assertIn("2 step(s) completed", state["status"])
        self.assertIsNone(state["marker"])           # the resume marker is cleared when done


class AutomationEngineStepsTest(unittest.TestCase):
    """backend/automation_engine.py walks the same wizards (hybrid mode: it
    fills every step and never submits)."""

    def apply(self, url):
        sys.path.insert(0, str(HERE.parent.parent / "backend"))
        import automation_engine
        return automation_engine.submit_application_headless("", PROFILE, url, mode="hybrid")

    def test_single_page_wizard(self):
        r = self.apply((WIDGETS / "wizard_spa.html").resolve().as_uri())
        self.assertTrue(r["success"], r.get("error"))
        self.assertEqual((r["steps_advanced"], r["step_stop"]), (3, None))
        self.assertEqual([x for x in r["fill_report"] if x["status"] != "verified"], [])
        self.assertIn("Autofill completed. Submit skipped (run in hybrid mode).", r["logs"])

    def test_page_load_wizard(self):
        r = self.apply((WIDGETS / "wizard_pages" / "page1.html").resolve().as_uri())
        self.assertTrue(r["success"], r.get("error"))
        self.assertEqual((r["steps_advanced"], r["step_stop"]), (2, None))
        labels = {x["label"] for x in r["fill_report"]}
        self.assertTrue({"Current company", "Current job title"} <= labels, labels)


if __name__ == "__main__":
    unittest.main()
