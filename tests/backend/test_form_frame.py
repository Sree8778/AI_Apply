"""_form_frame picks the frame that actually holds the application form."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from playwright.sync_api import sync_playwright  # noqa: E402

from automation_engine import _form_frame  # noqa: E402

FORM = "<form><input name=first><input name=last><input type=email><textarea></textarea></form>"


class FormFrameTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def page_with(self, html):
        page = self.browser.new_page()
        self.addCleanup(page.close)
        page.set_content(html)
        page.wait_for_load_state("load")
        return page

    def test_embedded_iframe_form_is_chosen(self):
        # A careers page with a newsletter box, and the ATS form in an iframe.
        page = self.page_with(
            "<input type=email placeholder='Newsletter'>"
            f"<iframe id=grnhse_iframe srcdoc=\"{FORM}\" width=600 height=400></iframe>"
        )
        frame = _form_frame(page)
        self.assertIsNot(frame, page.main_frame)
        self.assertEqual(frame.evaluate("document.querySelectorAll('input').length"), 3)

    def test_main_frame_form_is_chosen(self):
        page = self.page_with(FORM + "<iframe srcdoc=\"<input type=text>\"></iframe>")
        self.assertIs(_form_frame(page), page.main_frame)

    def test_main_frame_wins_ties_and_empty_pages(self):
        page = self.page_with("<p>No form here</p><iframe srcdoc='<p>ad</p>'></iframe>")
        self.assertIs(_form_frame(page), page.main_frame)

    def test_hidden_fields_do_not_count(self):
        # A hidden iframe-embedded form loses to the visible one on the page.
        page = self.page_with(
            FORM + f"<iframe style='display:none' srcdoc=\"{FORM}{FORM}\"></iframe>"
        )
        self.assertIs(_form_frame(page), page.main_frame)


if __name__ == "__main__":
    unittest.main()
