"""Learning from the candidate's corrections (content.js), against
widgets/learning_form.html.

    python -m unittest discover -s tests/autofill -p "test_*.py"

The first visit fills the form, then the candidate corrects it with real
(trusted) keyboard and mouse input. The second visit, with the same
extension storage, must apply what was learned.
"""
import json
import sys
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))

import run  # noqa: E402
from test_steps import PROFILE, open_with_content_script  # noqa: E402

FORM = (HERE / "widgets" / "learning_form.html").resolve().as_uri()

READ = """() => ({
  first: document.getElementById('first').value,
  reach: document.getElementById('reach').value,
  refco: document.getElementById('refco').value,
  notice: document.getElementById('notice').value,
  mode: document.getElementById('mode').selectedOptions[0].text,
  travel: (document.querySelector('input[name=travel]:checked') || {}).value || null,
})"""


def autofill(page):
    return page.evaluate("""(profile) => new Promise((resolve) => {
        window.__harnessListener({ action: 'autofill', profile }, {}, resolve);
        setTimeout(() => resolve({ timeout: true }), 20000);
      })""", PROFILE)


def retype(page, selector, text):
    page.click(selector)
    page.keyboard.press("Control+A")
    if text:
        page.keyboard.type(text)
    else:
        page.keyboard.press("Delete")
    page.keyboard.press("Tab")  # the change event fires on leaving the field


class LearningTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = open_with_content_script(browser, FORM)
            autofill(page)
            cls.first_visit = page.evaluate(READ)
            # The candidate's corrections, as real input.
            retype(page, "#reach", "zemail@harness.test")
            retype(page, "#refco", "")
            retype(page, "#notice", "30 days")
            page.focus("#mode")
            page.keyboard.press("ArrowDown")
            page.keyboard.press("ArrowDown")  # Hybrid
            page.keyboard.press("Tab")
            page.click("text=Yes")
            page.wait_for_timeout(300)
            storage = lambda: json.loads(page.evaluate("sessionStorage.getItem('__ezmatch_test_storage')") or "{}")
            cls.stored = storage()
            # Second visit: same extension storage, fresh page.
            page.reload(wait_until="load")
            page.wait_for_function("() => typeof window.__harnessListener === 'function'")
            autofill(page)
            cls.second_visit = page.evaluate(READ)
            cls.submitted = page.evaluate("Boolean(window.__submitted)")
            browser.close()

    def test_first_visit_is_what_the_rules_do(self):
        self.assertEqual(self.first_visit["first"], "Zfirst")
        self.assertEqual(self.first_visit["reach"], "")           # no rule knows this label
        self.assertEqual(self.first_visit["refco"], "Zcompany0")  # the company rule, wrongly

    def test_learned_mapping_fills_a_missed_field(self):
        self.assertEqual(self.second_visit["reach"], "zemail@harness.test")

    def test_cleared_field_is_left_empty(self):
        self.assertEqual(self.second_visit["refco"], "")

    def test_own_answers_are_reused(self):
        self.assertEqual(self.second_visit["notice"], "30 days")
        self.assertEqual(self.second_visit["mode"], "Hybrid")
        self.assertEqual(self.second_visit["travel"], "yes")

    def test_everything_else_unchanged(self):
        self.assertEqual(self.second_visit["first"], "Zfirst")
        self.assertFalse(self.submitted)

    def test_training_queue_holds_labels_and_attributes_only(self):
        queue = self.stored.get("ezmatch_corrections_queue_v1") or []
        pairs = {(c["label"], c["from"], c["to"]) for c in queue}
        self.assertEqual(pairs, {("Best way to reach you", None, "email"),
                                 ("Referrer's company", "current_company", "other")})
        text = json.dumps(queue)
        for value in ("zemail@harness.test", "Zcompany0", "30 days", "Hybrid"):
            self.assertNotIn(value, text)

    def test_nothing_learned_from_ezmatchs_own_fills(self):
        learned = self.stored.get("ezmatch_learned_v1") or {}
        self.assertNotIn("first name", learned.get("mappings", {}))


if __name__ == "__main__":
    unittest.main()
