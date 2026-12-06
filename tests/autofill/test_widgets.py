"""Widget drivers and fill verification, against widgets/widget_zoo.html.

    python -m unittest discover -s tests/autofill -p "test_*.py"

Unlike the capture fixtures (static snapshots, scripts stripped), the zoo
keeps its scripts, so the widgets react the way the real ones do. The real
content.js runs its full fill once with the sentinel profile plus saved
screening answers; the tests then read what each widget shows and what the
fill report says.
"""
import copy
import sys
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))

import run  # noqa: E402

ZOO = HERE / "widgets" / "widget_zoo.html"

PROFILE = copy.deepcopy(run.SENTINEL_PROFILE)
PROFILE["personal"]["location"] = "Zcity, Zstate"
PROFILE["applicationDefaults"].update({
    "workAuthorization": {"authorizedToWork": "Yes", "needsSponsorship": "No"},
    "workPreferences": {"canRelocate": "Yes"},
})


class WidgetDriverTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1280, "height": 1600})
            page.route("**/*", lambda r: r.continue_() if r.request.url.startswith("file:") else r.abort())
            page.add_init_script(run.CHROME_STUB)
            page.goto(ZOO.resolve().as_uri(), wait_until="load")
            page.add_script_tag(path=str(run.CONTENT_JS))
            cls.response = page.evaluate(
                """(profile) => new Promise((resolve) => {
                     window.__harnessListener({ action: 'autofill', profile }, {}, resolve);
                     setTimeout(() => resolve({ timeout: true }), 20000);
                   })""",
                PROFILE,
            )
            page.wait_for_timeout(300)
            cls.state = page.evaluate("""() => ({
              first: document.getElementById('first').value,
              phone: document.getElementById('ph').value,
              linkedin: document.getElementById('li').value,
              location: document.getElementById('loc').value,
              sponsorship: (document.querySelector('.select__single-value') || {}).textContent || null,
              sponsorshipOpen: document.getElementById('q-spons').getAttribute('aria-expanded'),
              authorized: document.getElementById('wd-auth').textContent.trim(),
              source: document.getElementById('wd-source').textContent.trim(),
              relocate: [...document.querySelectorAll('[role=radio]')]
                .filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent),
              trap: window.__trapPicked,
              strayLists: [...document.querySelectorAll('body > ul[role=listbox]')].length,
              submitted: Boolean(window.__submitted),
            })""")
            cls.status_line = page.evaluate("document.getElementById('ezmatch-verify-status')?.textContent || ''")
            browser.close()
        cls.report = {r["label"]: r for r in (cls.response or {}).get("fillReport", [])}

    def status(self, label_part):
        hits = [r for label, r in self.report.items() if label_part.lower() in label.lower()]
        self.assertEqual(len(hits), 1, f"{label_part!r} in report: {sorted(self.report)}")
        return hits[0]["status"]

    def test_finished(self):
        self.assertNotIn("timeout", self.response)
        self.assertTrue(self.response.get("success"))
        self.assertFalse(self.state["submitted"])

    def test_react_select_combobox(self):
        self.assertEqual(self.state["sponsorship"], "No")
        self.assertEqual(self.state["sponsorshipOpen"], "false")
        self.assertEqual(self.status("sponsorship"), "verified")

    def test_workday_button_listbox(self):
        self.assertEqual(self.state["authorized"], "Yes")
        self.assertEqual(self.status("legally authorized"), "verified")

    def test_no_saved_answer_is_left_alone(self):
        self.assertEqual(self.state["source"], "Select One")
        self.assertEqual(self.state["strayLists"], 0)  # every popup it opened was closed

    def test_open_unrelated_list_is_never_used(self):
        self.assertIsNone(self.state["trap"])

    def test_aria_radio_group(self):
        self.assertEqual(self.state["relocate"], ["Yes"])
        self.assertEqual(self.status("relocate"), "verified")

    def test_location_typeahead_picks_the_suggestion(self):
        self.assertEqual(self.state["location"], "Zcity, Zstate, Zland")
        self.assertEqual(self.status("location"), "verified")

    def test_masked_phone_is_retyped(self):
        self.assertEqual(self.state["phone"], "(555) 000-1234")
        self.assertEqual(self.status("phone"), "repaired")

    def test_rejected_field_is_reported(self):
        self.assertEqual(self.state["linkedin"], "")
        self.assertEqual(self.status("linkedin"), "needs_review")
        self.assertIn("LinkedIn", self.status_line)

    def test_plain_field(self):
        self.assertEqual(self.state["first"], "Zfirst")
        self.assertEqual(self.status("first name"), "verified")


class AutomationEngineApiTest(unittest.TestCase):
    """The call sequence backend/automation_engine.py makes through
    window.__ezmatchAutoFill (no extension, no chrome.runtime)."""

    def test_engine_sequence_reports_what_did_not_hold(self):
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1280, "height": 1600})
            page.route("**/*", lambda r: r.continue_() if r.request.url.startswith("file:") else r.abort())
            page.goto(ZOO.resolve().as_uri(), wait_until="load")
            page.evaluate(run.CONTENT_JS.read_text(encoding="utf-8"))
            page.evaluate("(profile) => window.__ezmatchAutoFill.applyProfile(profile)", PROFILE)
            page.evaluate("() => window.__ezmatchAutoFill.fillFromApplicationDefaults()")
            page.evaluate("() => window.__ezmatchAutoFill.scanAndFill()")
            page.evaluate("() => window.__ezmatchAutoFill.driveTypeaheads()")
            report = page.evaluate("() => window.__ezmatchAutoFill.verifyFills()")
            again = page.evaluate("() => window.__ezmatchAutoFill.getFillReport()")
            browser.close()
        statuses = {r["label"]: r["status"] for r in report}
        self.assertEqual(report, again)
        self.assertEqual(statuses.get("LinkedIn profile"), "needs_review")  # would block auto-submit
        self.assertEqual(statuses.get("Phone"), "repaired")
        self.assertEqual(statuses.get("Are you legally authorized to work in the United States?"), "verified")


if __name__ == "__main__":
    unittest.main()
