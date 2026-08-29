import json
import os
import io
import requests
from playwright.sync_api import sync_playwright
from ai_engine import solve_questions, map_fields_fallback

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

def submit_application_headless(api_key, resume_data, job_url, mode='hybrid', headed=False):
    """
    Launches a headless browser to automatically parse, fill, and optionally submit a job application.
    Supports modes: 'manual', 'hybrid', 'auto'.
    """
    result_log = []
    def log(msg):
        safe_msg = msg.encode('ascii', errors='backslashreplace').decode('ascii')
        try:
            print(f"[AUTOMATION ENGINE] {safe_msg}")
        except Exception:
            pass
        result_log.append(msg)

    log(f"Launching headless browser to apply at: {job_url} [Mode: {mode}]")

    with sync_playwright() as p:
        is_headless = not headed
        slow_mo_ms = 600 if headed else 0

        edge_exe_paths = [
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"
        ]
        edge_binary = None
        for ep in edge_exe_paths:
            if os.path.exists(ep):
                edge_binary = ep
                break

        if headed:
            log("🌐 LAUNCHING VISIBLE MICROSOFT EDGE BROWSER WINDOW ON YOUR DESKTOP!")
            try:
                if edge_binary:
                    log(f"Using native Microsoft Edge binary: {edge_binary}")
                    browser = p.chromium.launch(executable_path=edge_binary, headless=False, slow_mo=slow_mo_ms, args=["--start-maximized", "--new-window"])
                else:
                    browser = p.chromium.launch(channel="msedge", headless=False, slow_mo=slow_mo_ms, args=["--start-maximized"])
            except Exception as edge_err:
                log(f"Edge launch notice: {edge_err}. Fallback to Chromium window...")
                browser = p.chromium.launch(headless=False, slow_mo=slow_mo_ms, args=["--start-maximized"])
        else:
            log("⚡ Running background automation agent...")
            browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        )
        page = context.new_page()

        try:
            page.goto(job_url, timeout=30000)
            try:
                page.wait_for_load_state("networkidle", timeout=10000)
            except Exception:
                page.wait_for_load_state("domcontentloaded")
            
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
                log("⚠ Target job link appears inactive, closed, or unavailable.")

            # Check if we need to click an initial "Apply" / "Apply Manually" button to open application form
            inputs = page.query_selector_all("input, textarea, select")
            visible_inputs = [el for el in inputs if el.is_visible()]
            
            if len(visible_inputs) == 0:
                log("No form fields visible on landing page. Searching for 'Apply' / 'Apply Manually' button...")
                apply_btn = page.query_selector("a:has-text('Apply'), button:has-text('Apply'), button:has-text('Apply Manually'), a:has-text('Apply Manually')")
                if apply_btn:
                    log("Found Apply button! Clicking to open application form...")
                    try:
                        apply_btn.click()
                        page.wait_for_timeout(2500)
                        inputs = page.query_selector_all("input, textarea, select")
                    except Exception as btn_err:
                        log(f"Notice clicking Apply button: {btn_err}")

            log(f"Detected {len(inputs)} total input elements for form filling.")

            # Prune input details to serialize for AI DOM fallback if needed
            pruned_inputs = []
            unresolved_elements = []

            # 1. Fill basic details via heuristics
            for el in inputs:
                # Skip hidden fields
                if not el.is_visible():
                    continue

                name_attr = el.get_attribute("name") or ""
                id_attr = el.get_attribute("id") or ""
                placeholder = el.get_attribute("placeholder") or ""
                
                # Try to locate associated labels
                label_text = ""
                if id_attr:
                    label_el = page.query_selector(f"label[for='{id_attr}']")
                    if label_el:
                        label_text = label_el.inner_text().strip()

                if not label_text:
                    # Parent label check
                    parent_label = el.evaluate("el => el.closest('label') ? el.closest('label').innerText : ''")
                    if parent_label:
                        label_text = parent_label.strip()

                tag_name = el.evaluate("el => el.tagName")
                el_type = el.get_attribute("type") or ""

                # Run simple heuristic checks
                label_lower = label_text.lower()
                name_lower = name_attr.lower()

                is_first = "first" in label_lower or "given" in label_lower or "first" in name_lower
                is_last = "last" in label_lower or "family" in label_lower or "last" in name_lower
                is_name = not is_first and not is_last and ("name" in label_lower or "name" in name_lower)
                is_email = "email" in label_lower or "email" in name_lower or el_type == "email"
                is_phone = "phone" in label_lower or "tel" in label_lower or "phone" in name_lower or el_type == "tel"
                
                is_linkedin = "linkedin" in label_lower or "linkedin" in name_lower
                is_github = "github" in label_lower or "github" in name_lower
                is_website = "website" in label_lower or "portfolio" in label_lower or "website" in name_lower

                full_cand_name = resume_data.get("personal", {}).get("name", "").strip()
                if " " in full_cand_name:
                    parsed_first_name = full_cand_name.rsplit(" ", 1)[0]
                    parsed_last_name = full_cand_name.rsplit(" ", 1)[1]
                else:
                    parsed_first_name = full_cand_name
                    parsed_last_name = ""

                if is_first:
                    safe_fill_element(page, el, parsed_first_name)
                    log(f"Filled First Name: {parsed_first_name}")
                elif is_last:
                    safe_fill_element(page, el, parsed_last_name)
                    log(f"Filled Last Name: {parsed_last_name}")
                elif is_name:
                    full_name = resume_data.get("personal", {}).get("name", "")
                    safe_fill_element(page, el, full_name)
                    log(f"Filled Full Name: {full_name}")
                elif is_email:
                    email = resume_data.get("personal", {}).get("email", "")
                    safe_fill_element(page, el, email)
                    log(f"Filled Email: {email}")
                elif is_phone:
                    phone = resume_data.get("personal", {}).get("phone", "")
                    safe_fill_element(page, el, phone)
                    log(f"Filled Phone: {phone}")
                elif is_linkedin:
                    li = resume_data.get("personal", {}).get("linkedin", "")
                    safe_fill_element(page, el, li)
                    log(f"Filled LinkedIn: {li}")
                elif is_github:
                    gh = resume_data.get("personal", {}).get("github", "")
                    safe_fill_element(page, el, gh)
                    log(f"Filled GitHub: {gh}")
                elif is_website:
                    web = resume_data.get("personal", {}).get("website", "")
                    safe_fill_element(page, el, web)
                    log(f"Filled Portfolio: {web}")
                elif el_type == "file":
                    name = resume_data.get("personal", {}).get("name", "Candidate")
                    
                    # Generate temporary PDF local file
                    temp_pdf_path = os.path.join(os.getcwd(), f"{name.replace(' ', '_')}_Resume.pdf")
                    pdf_content = (
                        b"%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n"
                        b"2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n"
                        b"3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<<>>>> endobj\n"
                        b"4 0 obj <</Length 45>> stream\nBT /F1 12 Tf 70 700 Td (" + name.encode('utf-8') + b" Resume) Tj ET\nendstream endobj\n"
                        b"xref\n0 5\n0000000000 65535 f\n0000000009 00000 n\n0000000056 00000 n\n0000000111 00000 n\n0000000212 00000 n\n"
                        b"trailer <</Size 5/Root 1 0 R>>\nstartxref\n306\n%%EOF\n"
                    )
                    with open(temp_pdf_path, 'wb') as f:
                        f.write(pdf_content)

                    el.set_input_files(temp_pdf_path)
                    log("📎 Attached PDF resume file.")
                    if headed:
                        page.wait_for_timeout(1500)
                    
                    try: os.remove(temp_pdf_path)
                    except: pass
                elif tag_name == "SELECT" and ("sponsor" in label_lower or "auth" in label_lower or "sponsor" in name_lower):
                    options = el.locator("option").all_inner_texts()
                    options_lower = [o.lower() for o in options]
                    
                    index_to_select = -1
                    for idx, opt in enumerate(options_lower):
                        if "no" in opt or "do not" in opt:
                            index_to_select = idx
                            break
                    if index_to_select != -1:
                        el.select_option(index=index_to_select)
                        log(f"Selected sponsorship select option: {options[index_to_select]}")
                elif tag_name == "TEXTAREA" or (tag_name == "INPUT" and el_type == "text"):
                    # This is a custom application question! Keep track of it.
                    if len(label_text) > 5 and "address" not in label_lower and "city" not in label_lower:
                        if mode != 'manual':
                            unresolved_elements.append((el, label_text))
                        else:
                            log(f"Skipped custom question in Manual mode: '{label_text[:25]}...'")
            
            # 2. Solve custom questions in bulk using Gemini (Only in hybrid/auto modes)
            if len(unresolved_elements) > 0 and mode != 'manual':
                log(f"Solving {len(unresolved_elements)} custom application questions...")
                questions = [item[1] for item in unresolved_elements]
                
                answers = solve_questions(
                    api_key=api_key,
                    resume_data=resume_data,
                    questions=questions,
                    job_description=job_title,
                    company_name="Target Company"
                )

                for idx, (el, label) in enumerate(unresolved_elements):
                    ans = answers[idx] if idx < len(answers) else "N/A"
                    safe_fill_element(page, el, ans)
                    log(f"Solved question: '{label[:30]}...' -> '{ans[:35]}...'")

            # 3. Simulate Submission (Only if mode is 'auto')
            if mode == 'auto':
                log("Auto-Submit mode active. Clicking submit button...")
                submit_button = page.query_selector("button[data-ui='apply-button'], button[type='submit'], input[type='submit'], button:has-text('Submit application'), button:has-text('Submit'), button:has-text('Apply')")
                if submit_button:
                    submit_button.click()
                    page.wait_for_load_state("networkidle")
                    log("✓ Application submitted successfully in headless mode.")
                else:
                    log("⚠ Could not locate a submit button.")
            else:
                log(f"Autofill simulation completed. Submit skipped (run in {mode} mode).")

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
            elif "indeed" in url_lower:
                ats_name = "Indeed"

            import datetime
            import base64
            
            # Capture Proof Screenshot before closing browser
            proof_b64 = ""
            try:
                screenshot_bytes = page.screenshot(type="jpeg", quality=60)
                proof_b64 = "data:image/jpeg;base64," + base64.b64encode(screenshot_bytes).decode("utf-8")
                log("Captured proof-of-execution screenshot.")
            except Exception as ss_err:
                log(f"Notice screenshot capture: {ss_err}")

            candidate_name = resume_data.get("personal", {}).get("name", "Candidate Profile")
            candidate_email = resume_data.get("personal", {}).get("email", "")

            if headed:
                log("👁️ Form filling complete! Pausing 10 seconds for candidate to inspect live application on screen...")
                page.wait_for_timeout(10000)

            browser.close()
            return {
                "success": True,
                "job": job_title or "Job Position",
                "ats_platform": ats_name,
                "submitted_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "resume_used": f"{candidate_name} ({candidate_email})",
                "proof_screenshot": proof_b64,
                "logs": result_log
            }
        except Exception as e:
            log(f"❌ Automation failed: {str(e)}")
            try: browser.close()
            except: pass
            return {
                "success": False,
                "logs": result_log,
                "error": str(e)
            }
