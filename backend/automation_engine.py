
def force_window_foreground(title_keyword="Chromium"):
    try:
        import ctypes
        user32 = ctypes.windll.user32

        def enum_windows_callback(hwnd, extra):
            if user32.IsWindowVisible(hwnd):
                length = user32.GetWindowTextLengthW(hwnd)
                if length > 0:
                    buff = ctypes.create_unicode_buffer(length + 1)
                    user32.GetWindowTextW(hwnd, buff, length + 1)
                    title = buff.value
                    if title_keyword.lower() in title.lower() or "edge" in title.lower() or "chrome" in title.lower() or "job" in title.lower() or "cloudflare" in title.lower():
                        # SW_RESTORE = 9, SW_SHOW = 5
                        user32.ShowWindow(hwnd, 9)
                        user32.SetForegroundWindow(hwnd)
            return True

        WNDENUMPROC = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_int, ctypes.c_int)
        user32.EnumWindows(WNDENUMPROC(enum_windows_callback), 0)
    except Exception as e:
        print("[AUTOMATION ENGINE] Notice focusing window:", e)

import base64
import datetime
import os
import shutil
import tempfile
from playwright.sync_api import sync_playwright

# How long a headed run holds the browser open for the candidate to review
# before closing, when it isn't cleanly auto-submitted. app.py's subprocess
# wait timeout for the headed launcher (run_edge_gui_standalone.py) must
# stay comfortably above this + typical navigation/fill time, or it kills a
# browser the user is still reviewing -- see the timeout comment there.
AUTO_APPLY_REVIEW_HOLD_SECONDS = 45

_CONTENT_JS_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "extension", "content.js")


def _build_minimal_resume_html(resume_data):
    """
    Honest, real one-page resume HTML for the rare case a profile has no
    uploaded resume file to attach (built manually, never had a PDF
    parsed/downloaded). This replaces what used to be a hardcoded fake
    single-line PDF stub -- an ATS resume-upload field should never receive
    a placeholder that isn't actually the candidate's resume.
    """
    personal = resume_data.get("personal", {}) or {}
    name = personal.get("name") or "Candidate"
    contact_bits = [b for b in [personal.get("email", ""), personal.get("phone", ""), personal.get("location", "")] if b]
    work_history = resume_data.get("work_history", []) or []
    education = resume_data.get("education", []) or []
    skills = resume_data.get("skills", []) or []

    def esc(s):
        return (str(s or "")
                .replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))

    work_html = ""
    for job in work_history:
        title = esc(job.get("position") or job.get("role") or "")
        company = esc(job.get("company", ""))
        dates = esc(job.get("dates") or job.get("duration") or "")
        achievements = job.get("achievements") or []
        bullets = "".join(f"<li>{esc(a)}</li>" for a in achievements if a)
        work_html += f"""
        <div style="margin-bottom:10px;">
          <div style="font-weight:700;">{title} — {company} <span style="font-weight:400;color:#555;">({dates})</span></div>
          <ul style="margin:4px 0 0 18px;">{bullets}</ul>
        </div>"""

    edu_html = ""
    for edu in education:
        degree = esc(edu.get("degree", ""))
        school = esc(edu.get("institution") or edu.get("school", ""))
        dates = esc(edu.get("dates") or edu.get("duration") or "")
        edu_html += f'<div style="margin-bottom:6px;">{degree} — {school} <span style="color:#555;">({dates})</span></div>'

    skills_html = esc(", ".join(skills)) if skills else ""

    return f"""<!doctype html><html><head><meta charset="utf-8"><style>
      body {{ font-family: Arial, Helvetica, sans-serif; color: #1a1a1a; padding: 24px; font-size: 13px; }}
      h1 {{ font-size: 20px; margin: 0 0 4px 0; }}
      h2 {{ font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #ccc; margin: 18px 0 8px 0; padding-bottom: 3px; }}
    </style></head><body>
      <h1>{esc(name)}</h1>
      <div style="color:#555;">{esc(" | ".join(contact_bits))}</div>
      <p>{esc(resume_data.get("summary", ""))}</p>
      {"<h2>Experience</h2>" + work_html if work_html else ""}
      {"<h2>Education</h2>" + edu_html if edu_html else ""}
      {"<h2>Skills</h2><div>" + skills_html + "</div>" if skills_html else ""}
    </body></html>"""


def _render_html_to_pdf_bytes(playwright, html):
    # page.pdf() is only supported in headless Chromium, so this always
    # spins up its own short-lived headless browser regardless of whether
    # the main automation browser is a headed/real-Edge window.
    pdf_browser = playwright.chromium.launch(headless=True)
    try:
        pdf_page = pdf_browser.new_page()
        pdf_page.set_content(html)
        return pdf_page.pdf(format="A4", print_background=True, margin={"top": "0.4in", "bottom": "0.4in", "left": "0.4in", "right": "0.4in"})
    finally:
        pdf_browser.close()


def _sniff_resume_extension(file_bytes):
    """
    The upload UI accepts both .pdf and .docx (see OnboardingWizard.jsx's
    file input), but the base64 payload it sends is just raw bytes under a
    field literally named `pdfBase64` -- nothing in the request says which
    of the two it actually is. Writing every upload out to a hardcoded
    `*.pdf` temp file meant a real .docx resume got handed to the ATS's file
    input as if it were a PDF: wrong content behind a .pdf name, which a
    real ATS can reject outright or silently store as a corrupt/unreadable
    "resume". Sniffing the file's own magic bytes (never trusting the
    hardcoded assumption) is robust regardless of upload path.
    """
    if file_bytes[:4] == b"%PDF":
        return ".pdf"
    if file_bytes[:4] == b"PK\x03\x04":
        return ".docx"
    return ".pdf"


def _resolve_resume_pdf_bytes(playwright, resume_data, resume_pdf_base64, log=None):
    """
    Real resume bytes for the file-upload field: the candidate's actual
    uploaded resume when available, or a genuinely-rendered fallback resume
    built from their profile data -- never the old hardcoded placeholder PDF.

    Every branch below logs which one it took via `log` (the same
    append_log the rest of this run's progress goes through, visible on the
    Application Review page) -- previously a missing/undecodable upload
    fell back to the generated resume completely silently, printed only to
    the server's own console where the candidate could never see it. A
    candidate who uploaded a real resume and got the generated one instead
    had no way to even know that happened, let alone why.
    """
    def _log(msg):
        if log:
            log(msg)

    if resume_pdf_base64:
        b64 = resume_pdf_base64
        if "," in b64 and b64.strip().lower().startswith("data:"):
            b64 = b64.split(",", 1)[1]
        try:
            decoded = base64.b64decode(b64)
            _log("Using your uploaded resume file.")
            return decoded
        except Exception as e:
            print(f"[AUTOMATION ENGINE] Could not decode provided resume PDF, rendering a fallback instead: {e}")
            _log(f"Couldn't read your uploaded resume file ({e}) -- attaching a generated resume from your profile instead.")
    else:
        _log("No uploaded resume file found for this profile/resume version -- attaching a generated resume from your profile instead.")
    return _render_html_to_pdf_bytes(playwright, _build_minimal_resume_html(resume_data))


def safe_fill_element(page, el, val):
    try:
        el.fill(val)
        page.evaluate('''([element, value]) => {
            const setter = element.tagName === 'TEXTAREA' ?
                (Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value') ? Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set : null) :
                (Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value') ? Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set : null);
            if (setter) setter.call(element, value);
            element.dispatchEvent(new Event('input', { bubbles: true }));
            element.dispatchEvent(new Event('change', { bubbles: true }));
            element.dispatchEvent(new Event('blur', { bubbles: true }));
        }''', [el, val])
    except Exception:
        pass


_COUNT_VISIBLE_FIELDS_JS = """() => Array.from(
    document.querySelectorAll('input:not([type=hidden]):not([type=search]), textarea, select')
).filter((e) => e.offsetParent || e.getClientRects().length).length"""


def _form_frame(page):
    """The frame that holds the application form: the main page, or an iframe.

    Many company careers pages embed the ATS form in an iframe (Greenhouse's
    grnhse_iframe, Lever and iCIMS embeds). Everything used to run against
    the top-level page only, which on those sites filled nothing. Picks the
    frame with the most visible form fields; the main frame wins ties.
    """
    best, best_count = page.main_frame, -1
    for frame in page.frames:
        try:
            count = frame.evaluate(_COUNT_VISIBLE_FIELDS_JS)
        except Exception:
            continue  # detached or not yet navigated
        if count > best_count:
            best, best_count = frame, count
    return best


def _close_automation_resources(context, browser_obj, temp_profile_dir):
    """
    Closes whichever of these are actually in play (persistent-context
    headed launches set context+temp_profile_dir with browser_obj left
    None; headless launches set browser_obj with no temp_profile_dir), and
    -- critically -- deletes the isolated temp profile directory. Without
    this, every headed run would leave a stray profile folder on disk
    forever, and worse, a bug here that leaves context unclosed keeps a
    whole Edge process tree running invisibly.
    """
    try:
        context.close()
    except Exception:
        pass
    if browser_obj:
        try:
            browser_obj.close()
        except Exception:
            pass
    if temp_profile_dir:
        try:
            shutil.rmtree(temp_profile_dir, ignore_errors=True)
        except Exception:
            pass


def submit_application_headless(api_key, resume_data, job_url, mode='hybrid', headed=False, resume_pdf_base64="", on_progress=None):
    """
    Launches a real (Playwright-driven) browser to fill, and optionally
    submit, a job application. Field-filling and question-answering are
    delegated to extension/content.js (injected directly into the page) so
    this shares the exact same classification, safety, and AI-answering
    logic as the Chrome extension -- not a separately-maintained, drifting
    copy of it. Supports modes: 'manual', 'hybrid', 'auto'.

    `on_progress(msg)`, if given, is called with the same narration text as
    the internal result_log -- lets a caller (the live-apply status
    endpoint) stream real progress instead of only seeing the final result.
    """
    result_log = []

    def log(msg):
        safe_msg = msg.encode('ascii', errors='backslashreplace').decode('ascii')
        try:
            print(f"[AUTOMATION ENGINE] {safe_msg}")
        except Exception:
            pass
        result_log.append(msg)
        if on_progress:
            try:
                on_progress(msg)
            except Exception:
                pass

    log(f"Launching browser to apply at: {job_url} [Mode: {mode}]")

    with sync_playwright() as p:
        slow_mo_ms = 800 if headed else 0
        browser_obj = None
        temp_profile_dir = None

        if headed:
            log("Launching a real Microsoft Edge window on your desktop...")
            launch_args = ["--start-maximized", "--new-window", "--disable-blink-features=AutomationControlled"]
            # A plain p.chromium.launch(channel="msedge") does NOT reliably
            # get its own isolated profile the way it does for Playwright's
            # bundled Chromium -- confirmed real: with a normal Edge session
            # already running, it attached to that SAME session (real
            # user-data-dir, the user's actual open tabs/logins), not a
            # fresh one. launch_persistent_context with an explicit, unique
            # temp directory is the only way to force real isolation
            # regardless of what's already running.
            temp_profile_dir = tempfile.mkdtemp(prefix="ai_apply_edge_profile_")
            try:
                context = p.chromium.launch_persistent_context(
                    temp_profile_dir, channel="msedge", headless=False,
                    slow_mo=slow_mo_ms, args=launch_args, no_viewport=True,
                )
                log("Launched real Microsoft Edge in an isolated profile.")
            except Exception as launch_err:
                log(f"Edge channel unavailable ({launch_err}), falling back to Chromium...")
                context = p.chromium.launch_persistent_context(
                    temp_profile_dir, headless=False,
                    slow_mo=slow_mo_ms, args=launch_args, no_viewport=True,
                )
            page = context.new_page()
        else:
            log("Running background automation agent...")
            browser_obj = p.chromium.launch(headless=True)
            context = browser_obj.new_context()
            page = context.new_page()

        try:
            page.goto(job_url, timeout=30000)
            try:
                page.wait_for_load_state("networkidle", timeout=10000)
            except Exception:
                page.wait_for_load_state("domcontentloaded")

            if headed:
                force_window_foreground("Edge")

            # Wait briefly for dynamic React/Vue ATS forms (Workable, Lever, Ashby, Workday) to mount
            try:
                page.wait_for_selector("input, textarea, select, button", timeout=5000)
            except Exception:
                pass

            # Dismiss Cookie Consent Banner & Backdrop FIRST so overlays do not intercept clicks or block React inputs
            try:
                page.evaluate('''() => {
                    const dialogs = document.querySelectorAll('[data-ui="cookie-consent"], [data-ui="backdrop"], [class*="cookie"]');
                    dialogs.forEach(el => el.remove());
                    const acceptBtn = document.querySelector('button[data-ui="cookie-consent-accept"]');
                    if (acceptBtn) acceptBtn.click();
                }''')
                page.wait_for_timeout(500)
            except Exception:
                pass

            page_title_str = page.title()
            job_title = page_title_str.split(" - ")[0] if page_title_str else "Job Position"
            log(f"Opened page: {page_title_str}")

            if "unavailable" in page_title_str.lower() or "404" in page_title_str or "not found" in page_title_str.lower():
                log("Warning: target job link appears inactive, closed, or unavailable.")

            # Check if we need to click an initial "Apply" / "Apply Manually" button to open application form
            # Confirmed real on Rippling: a job DESCRIPTION page (not the
            # application form) can still have a persistent header/nav
            # "Search" input that's visible on every page of the site --
            # counting that as "a form field is already here" made this
            # check skip searching for the real Apply button entirely, so
            # the button was never clicked and the application never
            # opened. Site-wide search boxes aren't part of any real
            # application form, so they shouldn't count here.
            visible_inputs = [
                el for el in page.query_selector_all("input, textarea, select")
                if el.is_visible()
                and el.get_attribute("type") != "search"
                and "search" not in (el.get_attribute("placeholder") or "").lower()
                and "search" not in (el.get_attribute("aria-label") or "").lower()
            ]
            if len(visible_inputs) == 0:
                log("No form fields visible on landing page. Searching for 'Apply' / 'Apply Manually' button...")
                # SmartRecruiters confirmed real: its own button literally
                # reads "I'm interested", never "Apply" at all -- neither
                # SmartRecruiters posting tested tonight was reachable
                # without this, since none of the "Apply"-text selectors
                # ever matched.
                apply_btn = page.query_selector("a:has-text('Apply'), button:has-text('Apply'), button:has-text('Apply Manually'), a:has-text('Apply Manually'), a:has-text(\"I'm interested\"), button:has-text(\"I'm interested\")")
                if apply_btn:
                    log("Found Apply button! Clicking to open application form...")
                    try:
                        apply_btn.click()
                        page.wait_for_timeout(2500)
                    except Exception as btn_err:
                        log(f"Notice clicking Apply button: {btn_err}")

                    # Workday confirmed real: clicking "Apply" opens a SECOND
                    # modal ("Start Your Application") with three options --
                    # "Autofill with Resume" (Workday's own resume-parsing
                    # convenience feature, a separate pipeline from ours),
                    # "Apply Manually" (a blank real application form), and
                    # "Use My Last Application" (only present/meaningful for
                    # a returning candidate). Without clicking through this,
                    # the automation stops here with 0 fields ever reached.
                    # "Apply Manually" is the one universal, safe choice --
                    # it doesn't depend on an existing account/prior
                    # application, and (like skipping Ashby's own autofill-
                    # helper file input) staying out of Workday's own resume-
                    # autofill pipeline avoids interfering with it.
                    apply_manually_btn = page.query_selector("button:has-text('Apply Manually'), a:has-text('Apply Manually')")
                    if apply_manually_btn:
                        log("Found Workday's 'Start Your Application' step -- choosing Apply Manually...")
                        try:
                            apply_manually_btn.click()
                            page.wait_for_timeout(2000)
                        except Exception as modal_err:
                            log(f"Notice clicking Apply Manually: {modal_err}")

            def inject_and_fill():
                # Inject the shared field-filling/AI-answering engine (same
                # file the Chrome extension runs) instead of a separately-
                # maintained Python reimplementation of field classification.
                # Re-injected fresh on every call since a navigation clears
                # whatever was injected into the previous document.
                #
                # page.evaluate(), not add_script_tag(path=...): confirmed
                # real on a live Ashby posting, add_script_tag inlines the
                # file as a plain <script> element, which a strict
                # Content-Security-Policy (script-src with a nonce/hash,
                # no 'unsafe-inline' -- Ashby, and any modern site built the
                # same way) blocks outright, failing the whole application
                # before a single field gets touched. evaluate() runs the
                # same source via CDP's Runtime.evaluate instead of the
                # HTML parser's <script> tag handling, which CSP's
                # script-src directive does not govern at all.
                # Into the frame holding the form, which may be an embedded
                # iframe rather than the top-level page (see _form_frame).
                target = _form_frame(page)
                if target is not page.main_frame:
                    log(f"Application form is inside an embedded frame: {target.url[:80]}")
                # Once per document: on a single-page wizard the injected
                # instance survives each step, and a second copy would fill
                # every field twice.
                if not target.evaluate("() => Boolean(window.__ezmatchAutoFill)"):
                    with open(_CONTENT_JS_PATH, "r", encoding="utf-8") as f:
                        target.evaluate(f.read())
                target.evaluate("(key) => window.__ezmatchAutoFill.setApiKey(key)", api_key or "")
                target.evaluate("(profile) => window.__ezmatchAutoFill.applyProfile(profile)", resume_data)
                # Fills radio/select questions the candidate has already
                # answered once in their profile (work authorization, EEO
                # self-ID, etc.) before the generic heuristic/AI passes run
                # -- same call the extension's own message handlers make.
                target.evaluate("() => window.__ezmatchAutoFill.fillFromApplicationDefaults()")
                # Multiple passes mirror the extension's own 2s periodic
                # re-scan: dynamic ATS forms (React/Vue) reveal more fields
                # (e.g. via "Add another experience" buttons) over the first
                # few seconds.
                for _ in range(3):
                    target.evaluate("() => window.__ezmatchAutoFill.scanAndFill()")
                    page.wait_for_timeout(1500)
                # Location fields that only keep a value picked from their
                # suggestion list: type the city, pick the matching suggestion.
                target.evaluate("() => window.__ezmatchAutoFill.driveTypeaheads()")

            # Some ATS platforms (Workday, iCIMS, UltiPro/UKG) require
            # logging into or creating an account before the real
            # application form ever appears. This loop fills+clicks through
            # up to MAX_GATE_STEPS such pages before falling through to the
            # real form's fill logic below. A page "looks like" a login/
            # account gate when it has a visible password field AND few
            # enough total fields that it's plausibly just a login form, not
            # a real application that happens to also ask for a password --
            # some ATSes do combine account-creation into the same page as
            # the real questions, and this must not treat that as a gate and
            # click away before the real questions get filled.
            #
            # Bounded and conservative by design: with no stored ATS account
            # password, or no obvious continue button, it stops rather than
            # guessing at a click that might do something unintended on a
            # real third-party site.
            MAX_GATE_STEPS = 3
            GATE_MAX_FIELDS = 6
            has_ats_password = bool((resume_data.get("applicationDefaults", {}) or {}).get("atsAccountPassword"))
            for gate_step in range(MAX_GATE_STEPS):
                inject_and_fill()
                visible_fields_now = [el for el in page.query_selector_all("input, textarea, select") if el.is_visible()]
                password_fields = [el for el in visible_fields_now if el.get_attribute("type") == "password"]
                looks_like_gate = bool(password_fields) and len(visible_fields_now) <= GATE_MAX_FIELDS
                if not looks_like_gate:
                    break  # real application form (or no password field at all) -- proceed below

                if not has_ats_password:
                    log("This page needs a password (account login/creation) and no Application Password is set in your profile -- stopping here rather than guessing. Set one in Profile -> Application Password.")
                    break

                log(f"Detected a login/account page (step {gate_step + 1}/{MAX_GATE_STEPS}) -- attempting to continue...")
                # Prefer account-creation over sign-in: this feature's stated
                # behavior (Profile -> Application Password) is auto-signup
                # on first encounter, and there's no way to know in advance
                # whether an account already exists for this candidate at
                # this specific ATS instance.
                gate_btn = (
                    page.query_selector("button:has-text('Create account'), a:has-text('Create account')") or
                    page.query_selector("button:has-text('Create Account'), a:has-text('Create Account')") or
                    page.query_selector("button:has-text('Sign up'), a:has-text('Sign up')") or
                    page.query_selector("button:has-text('Sign Up'), a:has-text('Sign Up')") or
                    page.query_selector("button:has-text('Continue'), input[type='submit'][value*='Continue' i]") or
                    page.query_selector("button:has-text('Sign in'), button:has-text('Sign In')") or
                    page.query_selector("button:has-text('Log in'), button:has-text('Log In')") or
                    page.query_selector("button[type='submit']")
                )
                if not gate_btn:
                    log("Couldn't find a way to continue past this login/account page -- stopping here.")
                    break
                try:
                    gate_btn.click()
                    try:
                        page.wait_for_load_state("networkidle", timeout=10000)
                    except Exception:
                        page.wait_for_load_state("domcontentloaded")
                    page.wait_for_timeout(1500)
                    log(f"Continued past the login/account page (now: {page.title()}).")
                except Exception as gate_err:
                    log(f"Notice continuing past login/account page: {gate_err}")
                    break
            else:
                log(f"Stopped after {MAX_GATE_STEPS} login/account steps without reaching a real application form.")

            # Multi-step applications (Workday, iCIMS, SuccessFactors, plain
            # multi-page forms): fill a step, check it held, click the form's
            # own Next/Continue, and repeat. content.js decides which button
            # is Next and which is the final Submit -- this loop never clicks
            # the final one (only the auto-mode block below may). It stops on
            # anything the candidate has to look at: a value that did not
            # hold, a required field it cannot answer, or the site's own
            # validation errors.
            MAX_FORM_STEPS = 10
            steps_advanced = 0
            step_stop = None  # why the walk ended before a final step, if it did
            fill_report = []
            for form_step in range(MAX_FORM_STEPS):
                if form_step > 0:
                    inject_and_fill()
                # Resume file upload: browsers never allow scripts (extension or
                # page-injected) to set an <input type="file">'s files directly --
                # only Playwright's CDP-backed set_input_files can. This is why
                # content.js never attempts file inputs itself.
                form_frame = _form_frame(page)
                file_inputs_all = [el for el in form_frame.query_selector_all('input[type="file"]') if el.is_visible()]
                # Confirmed real on Ashby: a second, separate file input exists
                # purely as a "smart-fill this application from your resume"
                # convenience helper (its own upload-and-parse pipeline, unrelated
                # to the actual application's resume field) -- both were
                # "visible" per Playwright's own check (a 1x1px visually-hidden
                # element still counts). Uploading to it too is redundant with
                # our own field-filling and can kick off a second, unrelated
                # upload attempt for no benefit -- skip anything that self-
                # identifies as such a helper, and when more than one candidate
                # remains, prefer the one marked required -- the real submission
                # field almost always is. (This was NOT, on its own, the cause
                # of the "failed to upload" toast seen during testing -- see the
                # comment below at the temp-file cleanup for the actual cause.)
                def _is_autofill_helper(el):
                    try:
                        return bool(el.evaluate("el => !!el.closest('[class*=\"autofill\"]')"))
                    except Exception:
                        return False
                file_inputs = [el for el in file_inputs_all if not _is_autofill_helper(el)]
                if not file_inputs:
                    file_inputs = file_inputs_all
                if len(file_inputs) > 1:
                    required_inputs = [el for el in file_inputs if el.get_attribute("required") is not None]
                    if required_inputs:
                        file_inputs = required_inputs
                if file_inputs:
                    pdf_bytes = _resolve_resume_pdf_bytes(p, resume_data, resume_pdf_base64, log=log)
                    candidate_name = (resume_data.get("personal", {}) or {}).get("name", "Candidate")
                    resume_ext = _sniff_resume_extension(pdf_bytes)
                    temp_pdf_path = os.path.join(tempfile.gettempdir(), f"{candidate_name.replace(' ', '_')}_Resume_{os.getpid()}{resume_ext}")
                    try:
                        with open(temp_pdf_path, "wb") as f:
                            f.write(pdf_bytes)
                        for el in file_inputs:
                            try:
                                el.set_input_files(temp_pdf_path)
                                log("Attached resume file.")
                            except Exception as file_err:
                                log(f"Notice attaching resume file: {file_err}")
                        # Confirmed real, reproducible bug (bisected via a
                        # standalone repro script, see scratchpad/overnight/
                        # SESSION_LOG.md): deleting temp_pdf_path immediately
                        # after set_input_files() returns causes Ashby's resume
                        # upload to fail with net::ERR_ALPN_NEGOTIATION_FAILED on
                        # its S3 PUT -- a TLS-handshake-level failure, not a
                        # "file not found". The exact browser-internal mechanism
                        # isn't fully pinned down (network capture ruled out a
                        # slow/incomplete upload -- the failing S3 request never
                        # even completes its handshake), but it reproduces
                        # deterministically when the temp file is deleted right
                        # away and reproduces zero times across repeated runs
                        # once real wall-clock time is given first. Note this
                        # must be an unconditional sleep, not
                        # wait_for_load_state("networkidle") -- that can return
                        # near-instantly if the network already looks idle at
                        # the moment it's called (confirmed: that version still
                        # reproduced the failure), which doesn't reliably buy
                        # any actual delay.
                        if file_inputs:
                            page.wait_for_timeout(6000)
                    finally:
                        try:
                            os.remove(temp_pdf_path)
                        except Exception:
                            pass

                # Batched AI answering for open-ended + radio/select questions --
                # same identity/consent-question safety guards as the extension.
                form_frame.evaluate("() => window.__ezmatchAutoFill.mapFieldsWithAI()")
                form_frame.evaluate("() => window.__ezmatchAutoFill.fillQuestionsWithAI()")
                page.wait_for_timeout(1000)

                # Re-read every value the fill set: frameworks can quietly undo a
                # write (masked inputs, type-aheads, controlled components).
                step_report = form_frame.evaluate("() => window.__ezmatchAutoFill.verifyFills()") or []
                fill_report.extend(step_report)
                not_kept = [r for r in fill_report if r.get("status") == "needs_review"]
                repaired = [r for r in step_report if r.get("status") == "repaired"]
                if repaired:
                    log(f"Re-typed {len(repaired)} field(s) the page had reset: {', '.join(r['label'][:40] for r in repaired[:5])}")
                if not_kept:
                    log(f"{len(not_kept)} field(s) did not keep their value: {', '.join(r['label'][:40] for r in not_kept[:5])}")

                unfilled_required = form_frame.evaluate("() => window.__ezmatchAutoFill.getUnfilledRequiredFields()") or []
                filled_fields = form_frame.evaluate("() => window.__ezmatchAutoFill.getAllFormFieldsSnapshot()") or []

                if not_kept or unfilled_required:
                    break  # reported below; the candidate answers these first
                state = form_frame.evaluate("() => window.__ezmatchAutoFill.getStepState()") or {}
                if not state.get("hasNext"):
                    break  # single-page form, or the last step (Submit only)
                if form_step == MAX_FORM_STEPS - 1:
                    step_stop = "step_limit"
                    log(f"Stopped after {MAX_FORM_STEPS} steps without reaching the last one.")
                    break
                log(f"Step done{(' (' + state['title'] + ')') if state.get('title') else ''}; clicking '{state.get('nextLabel')}'...")
                try:
                    nav = form_frame.evaluate("() => window.__ezmatchAutoFill.goToNextStep()") or {}
                except Exception as nav_err:
                    # The click loaded a new page, which destroys the
                    # document this call was running in.
                    if "context was destroyed" not in str(nav_err) and "navigat" not in str(nav_err).lower():
                        raise
                    nav = {"status": "navigating"}
                status = nav.get("status")
                if status == "navigating":
                    try:
                        page.wait_for_load_state("domcontentloaded", timeout=20000)
                        page.wait_for_load_state("networkidle", timeout=10000)
                    except Exception:
                        pass
                    page.wait_for_timeout(1000)
                elif status != "advanced":
                    step_stop = status
                    detail = "; ".join(nav.get("errors") or [])
                    log(f"Stopped moving through the form: {status}{(' -- ' + detail) if detail else ''}")
                    break
                steps_advanced += 1
            if steps_advanced:
                log(f"Completed {steps_advanced} step(s) of a multi-step application.")

            # Detect ATS platform name
            ats_name = "Custom Portal"
            url_lower = job_url.lower()
            if "greenhouse.io" in url_lower:
                ats_name = "Greenhouse"
            elif "lever.co" in url_lower:
                ats_name = "Lever"
            elif "workday" in url_lower or "myworkdayjobs" in url_lower:
                ats_name = "Workday"
            elif "ashbyhq" in url_lower:
                ats_name = "Ashby"
            elif "workable" in url_lower:
                ats_name = "Workable"
            elif "dayforcehcm" in url_lower:
                # Confirmed real: Dayforce's own job URLs commonly include
                # a "INDEEDJOBS" path segment for postings sourced via
                # Indeed (e.g. jobs.dayforcehcm.com/.../INDEEDJOBS/jobs/...)
                # -- checked BEFORE the generic "indeed" substring check
                # below, which would otherwise misdetect these as the
                # Indeed platform itself rather than Dayforce.
                ats_name = "Dayforce"
            elif "indeed.com" in url_lower:
                ats_name = "Indeed"
            elif "ultipro" in url_lower or "ukg" in url_lower:
                ats_name = "UltiPro/UKG"

            # Submission -- only in 'auto' mode, and only if every real
            # (non-identity, non-consent) required field actually got filled.
            # A candidate's application should never be blind-submitted with
            # required fields still empty just because the mode says 'auto'.
            auto_submit_blocked = False
            if mode == 'auto':
                if step_stop:
                    auto_submit_blocked = True
                    log(f"Auto-submit blocked: the form's last step was not reached ({step_stop}).")
                elif not_kept:
                    auto_submit_blocked = True
                    log("Auto-submit blocked: some filled values did not hold on the page; review them first.")
                elif unfilled_required:
                    auto_submit_blocked = True
                    # getUnfilledRequiredFields() now returns {label, type,
                    # options} dicts (richer shape for the Complete-Your-
                    # Profile modal) instead of bare strings.
                    labels = [f.get("label", "") if isinstance(f, dict) else f for f in unfilled_required]
                    log(f"Auto-submit blocked: {len(unfilled_required)} required field(s) still need input: {', '.join(labels[:5])}")
                else:
                    log("Auto-Submit mode active. Clicking submit button...")
                    submit_button = form_frame.query_selector("button[data-ui='apply-button'], button[type='submit'], input[type='submit'], button:has-text('Submit application'), button:has-text('Submit'), button:has-text('Apply')")
                    if submit_button:
                        submit_button.click()
                        page.wait_for_load_state("networkidle")
                        log("Application submitted successfully.")
                    else:
                        auto_submit_blocked = True
                        log("Auto-submit blocked: could not locate a submit button.")
            else:
                log(f"Autofill completed. Submit skipped (run in {mode} mode).")

            # Hold the browser open for the candidate to review only when
            # there's actually something to review -- not after a clean
            # auto-submit, and not for headless (non-watched) runs.
            if headed and (mode != 'auto' or auto_submit_blocked):
                log(f"Waiting {AUTO_APPLY_REVIEW_HOLD_SECONDS}s for your review before closing...")
                page.wait_for_timeout(AUTO_APPLY_REVIEW_HOLD_SECONDS * 1000)

            # Capture Proof Screenshot before closing browser
            proof_b64 = ""
            try:
                screenshot_bytes = page.screenshot(type="jpeg", quality=60)
                proof_b64 = "data:image/jpeg;base64," + base64.b64encode(screenshot_bytes).decode("utf-8")
                log("Captured proof-of-execution screenshot.")
            except Exception as ss_err:
                log(f"Notice screenshot capture: {ss_err}")

            candidate_name = (resume_data.get("personal", {}) or {}).get("name", "Candidate Profile")
            candidate_email = (resume_data.get("personal", {}) or {}).get("email", "")

            _close_automation_resources(context, browser_obj, temp_profile_dir)
            return {
                "success": True,
                "job": job_title or "Job Position",
                "ats_platform": ats_name,
                "submitted_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "resume_used": f"{candidate_name} ({candidate_email})",
                "proof_screenshot": proof_b64,
                "unfilled_required_fields": unfilled_required,
                "filled_fields": filled_fields,
                "fill_report": fill_report,
                "steps_advanced": steps_advanced,
                "step_stop": step_stop,
                "auto_submit_blocked": auto_submit_blocked,
                "logs": result_log,
            }
        except Exception as e:
            log(f"Automation failed: {str(e)}")
            _close_automation_resources(context, browser_obj, temp_profile_dir)
            return {
                "success": False,
                "logs": result_log,
                "error": str(e)
            }
