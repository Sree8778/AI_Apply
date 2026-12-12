import re
import sys
import time
import json
import socket
import uuid
import threading
import ipaddress
from urllib.parse import urlparse, urljoin
from flask import Flask, request, jsonify, send_file, Response
from flask_cors import CORS
import io
import os
import requests
from ai_engine import solve_questions, generate_cover_letter, map_fields_fallback, parse_resume_file, evaluate_ats_score, generate_mock_questions, grade_mock_answer, suggest_buddy_answer, generate_career_template, generate_tailored_resume, generate_voice_interview_turn, evaluate_voice_interview, enhance_section, classify_inbox_message, generate_assistant_reply
from automation_engine import submit_application_headless, AUTO_APPLY_REVIEW_HOLD_SECONDS
import huggingface_engine
from auth import verify_request_user
from job_discovery import search_seed_company_jobs
import vault
import learning
from learning import corrections as learning_corrections
app = Flask(__name__)
CORS(app)  # Enable CORS for Chrome Extension and React Dashboard

@app.route('/sandbox.html', methods=['GET'])
def serve_sandbox():
    return send_file('sandbox.html')

@app.route('/sandbox_gated.html', methods=['GET'])
def serve_sandbox_gated():
    # Local, safe test harness for multi-step ATS navigation (login/account
    # gate -> real form) -- lets this be exercised end-to-end without
    # touching a real company's ATS instance.
    return send_file('sandbox_gated.html')

@app.route('/sandbox_questions.html', methods=['GET'])
def serve_sandbox_questions():
    # Local, safe test harness for radio-group (structured Application
    # Defaults) and open-ended custom-question (AI-answered) field filling.
    return send_file('sandbox_questions.html')

@app.route('/api/solve-questions', methods=['POST'])
def api_solve_questions():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    resume_data = data.get('resumeData', {})
    questions = data.get('questions', [])
    job_description = data.get('jobDescription', '')
    company_name = data.get('companyName', '')
    # Optional, parallel to `questions`: each entry is either null (free-text
    # question) or a list of exact choices for a multiple-choice question
    # (e.g. a radio group's option labels) -- see solve_questions() for why
    # the model is constrained to return one of these verbatim.
    options = data.get('options')

    if not api_key:
        return jsonify({"error": "Gemini API Key is missing. Add it in settings."}), 400
    if not resume_data or not questions:
        return jsonify({"error": "Missing resumeData or questions"}), 400

    try:
        answers = solve_questions(api_key, resume_data, questions, job_description, company_name, options)
        return jsonify({"answers": answers}), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/generate-cover-letter', methods=['POST'])
def api_generate_cover_letter():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    resume_data = data.get('resumeData', {})
    job_description = data.get('jobDescription', '')
    company_name = data.get('companyName', '')
    passcode = request.headers.get('X-Passcode') or data.get('passcode', '')

    if not api_key:
        return jsonify({"error": "Gemini API Key is missing. Add it in settings."}), 400
    if not resume_data or not job_description:
        return jsonify({"error": "Missing resumeData or jobDescription"}), 400

    try:
        letter = generate_cover_letter(api_key, resume_data, job_description, company_name, passcode)
        return jsonify({"coverLetter": letter}), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/map-dom', methods=['POST'])
def api_map_dom():
    data = request.get_json(silent=True) or {}
    api_key = request.headers.get('X-Gemini-Key') or data.get('apiKey')
    # "fields" is the current shape (descriptions only, no candidate data);
    # "inputs" is accepted from older callers.
    fields = data.get('fields') or data.get('inputs') or []
    if not isinstance(fields, list):
        return jsonify({"error": "fields must be a list"}), 400
    fields = [f for f in fields if isinstance(f, dict) and f.get('id')]

    # The local classifier (trained on labelled forms and the candidate's
    # corrections) answers what it is sure of; Gemini gets the rest. Without
    # a key, only the classifier's answers come back, marked partial so the
    # extension does not cache "other" for fields nobody looked at.
    mappings, source = {}, {}
    model = learning.load_model()
    if model:
        for f in fields:
            key = model.confident(f)
            if key:
                mappings[f['id']] = key
                source[f['id']] = "model"
    rest = [f for f in fields if f['id'] not in mappings]
    if rest and api_key:
        try:
            for fid, key in map_fields_fallback(api_key, rest).items():
                mappings[fid] = key
                source[fid] = "gemini"
        except Exception as e:
            import traceback
            traceback.print_exc()
            if not mappings:
                return jsonify({"error": str(e)}), 500
    return jsonify({"mappings": mappings, "source": source,
                    "partial": bool(rest) and not api_key}), 200


@app.route('/api/learning/corrections', methods=['POST'])
def api_learning_corrections():
    """Corrections from the extension: labels and attribute names only."""
    data = request.get_json(silent=True) or {}
    records = data.get('corrections')
    if not isinstance(records, list):
        return jsonify({"error": "corrections must be a list"}), 400
    return jsonify({"saved": learning_corrections.add_corrections(records)}), 200


@app.route('/api/learning/stats', methods=['GET'])
def api_learning_stats():
    model = learning.load_model()
    return jsonify({
        "corrections": len(learning_corrections.load_corrections()),
        "model": {"threshold": model.threshold, "meta": model.meta} if model else None,
    }), 200

@app.route('/api/generate-pdf', methods=['POST'])
def api_generate_pdf():
    # Helper to return a mock PDF for form attachment
    data = request.json or {}
    name = data.get('name', 'Candidate')
    
    # Simple valid minimal PDF stream
    pdf_content = (
        b"%PDF-1.4\n"
        b"1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n"
        b"2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n"
        b"3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<<>>>> endobj\n"
        b"4 0 obj <</Length 45>> stream\n"
        b"BT /F1 12 Tf 70 700 Td (" + name.encode('utf-8') + b" Resume) Tj ET\n"
        b"endstream endobj\n"
        b"xref\n"
        b"0 5\n"
        b"0000000000 65535 f\n"
        b"0000000009 00000 n\n"
        b"0000000056 00000 n\n"
        b"0000000111 00000 n\n"
        b"0000000212 00000 n\n"
        b"trailer <</Size 5/Root 1 0 R>>\n"
        b"startxref\n"
        b"306\n"
        b"%%EOF\n"
    )
    
    mem_file = io.BytesIO(pdf_content)
    return send_file(
        mem_file,
        mimetype='application/pdf',
        as_attachment=True,
        download_name=f"{name.replace(' ', '_')}_Resume.pdf"
    )

def clean_cover_letter_body(text, name=""):
    if not text:
        return ""
    text = text.replace('\r\n', '\n')
    lines = [line.strip() for line in text.split('\n')]
    
    # 1. Clean up opening header details (strip lines before the salutation)
    salutation_idx = 0
    for idx, line in enumerate(lines[:12]):
        line_lower = line.lower().rstrip(',. ')
        if line_lower.startswith(("dear", "to ", "to whom", "hello", "greetings")):
            salutation_idx = idx
            break
            
    if salutation_idx > 0:
        lines = lines[salutation_idx:]
        
    # 2. Clean up closing signature (strip lines starting from the closing word)
    while lines and not lines[-1]:
        lines.pop()
        
    for i in range(len(lines) - 1, max(-1, len(lines) - 6), -1):
        line = lines[i].lower().rstrip(',. ')
        if len(line) <= 25 and line in ["sincerely", "best regards", "kind regards", "regards", "respectfully", "thank you", "thanks", "best", "warmly", "warm regards", "with best regards"]:
            lines = lines[:i]
            break

    while lines and not lines[-1]:
        lines.pop()

    return "\n".join(lines)


def format_url(url):
    if not url:
        return ""
    url = url.strip()
    if not url.lower().startswith(("http://", "https://")):
        return "https://" + url
    return url


@app.route('/api/generate-cover-letter-pdf', methods=['POST'])
def api_generate_cover_letter_pdf():
    data = request.json or {}
    name = data.get('name', 'Candidate')
    email = data.get('email', '')
    phone = data.get('phone', '')
    linkedin = data.get('linkedin', '')
    github = data.get('github', '')
    company = data.get('companyName', 'Hiring Committee')
    text = data.get('text', 'Dear Hiring Manager,\n\nI am excited to apply...')
    
    linkedin_url = format_url(linkedin)
    github_url = format_url(github)
    
    # Format date
    from datetime import datetime
    date_str = datetime.now().strftime("%B %d, %Y")
    
    # Clean cover letter body of duplicate signature
    cleaned_text = clean_cover_letter_body(text, name)
    
    # Separate text into paragraph tags
    paragraphs_html = ""
    for p in cleaned_text.split('\n'):
        clean_p = p.strip()
        if clean_p:
            paragraphs_html += f"<p class='paragraph'>{clean_p}</p>\n"
            
    # Compose HTML structure styled to HIG design guidelines
    html_content = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    @import url('https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400..800;1,400..800&display=swap');
    body {{
      font-family: 'EB Garamond', 'Georgia', serif;
      color: #111827;
      line-height: 1.5;
      font-size: 11pt;
      margin: 0;
      padding: 0;
    }}
    .header {{
      text-align: center;
      margin-bottom: 20px;
    }}
    .name {{
      font-size: 22pt;
      font-weight: bold;
      color: #111111;
      margin: 0 0 4px 0;
      letter-spacing: -0.01em;
    }}
    .contact-row {{
      font-size: 10pt;
      color: #4b5563;
      margin-bottom: 8px;
    }}
    .contact-row a {{
      color: #1e40af;
      text-decoration: underline;
    }}
    .divider {{
      border-top: 1px solid #d1d5db;
      margin-bottom: 20px;
    }}
    .recipient {{
      font-size: 11pt;
      color: #374151;
      margin-bottom: 20px;
      line-height: 1.4;
    }}
    .date {{
      font-size: 11pt;
      color: #374151;
      margin-bottom: 20px;
    }}
    .body {{
      font-size: 11pt;
      text-align: justify;
    }}
    .paragraph {{
      margin-bottom: 16px;
      text-indent: 0;
    }}
    .closing {{
      margin-top: 28px;
      line-height: 1.5;
    }}
  </style>
</head>
<body>
  <div class="header">
    <h1 class="name">{name}</h1>
    <div class="contact-row">
      {" &nbsp;•&nbsp; ".join(filter(None, [
        email,
        phone,
        f"<a href='{linkedin_url}'>LinkedIn</a>" if linkedin else None,
        f"<a href='{github_url}'>GitHub</a>" if github else None
      ]))}
    </div>
    <div class="divider"></div>
  </div>
  
  <div class="date">{date_str}</div>
  
  <div class="recipient">
    <strong>Hiring Committee</strong><br>
    {company}
  </div>
  
  <div class="body">
    {paragraphs_html}
  </div>
  
  <div class="closing">
    Sincerely,<br><br><br>
    <strong>{name}</strong>
  </div>
</body>
</html>
"""

    # Compile HTML to PDF using Playwright headless context
    pdf_bytes = b""
    try:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()
            page.set_content(html_content)
            
            # Print to PDF with clean margins
            pdf_bytes = page.pdf(
                format="A4",
                print_background=True,
                margin={
                    "top": "0.75in",
                    "bottom": "0.75in",
                    "left": "0.75in",
                    "right": "0.75in"
                }
            )
            browser.close()
    except Exception as e:
        print(f"[PDF Compiler Error] Failed compiling via Playwright: {e}")
        # Fallback minimal valid PDF
        pdf_bytes = (
            b"%PDF-1.4\n"
            b"1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n"
            b"2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n"
            b"3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<<>>>> endobj\n"
            b"4 0 obj <</Length 200>> stream\n"
            b"BT /F1 12 Tf 70 700 Td (" + name.encode('utf-8') + b" Cover Letter) Tj ET\n"
            b"endstream endobj\n"
            b"xref\n0 5\n0000000000 65535 f\n0000000009 00000 n\n0000000056 00000 n\n0000000111 00000 n\n0000000212 00000 n\ntrailer <</Size 5/Root 1 0 R>>\nstartxref\n306\n%%EOF\n"
        )
        
    mem_file = io.BytesIO(pdf_bytes)
    return send_file(
        mem_file,
        mimetype='application/pdf',
        as_attachment=True,
        download_name=f"{name.replace(' ', '_')}_CoverLetter.pdf"
    )

@app.route('/api/generate-latex-tex', methods=['POST'])
def api_generate_latex_tex():
    data = request.json or {}
    name = data.get('name', 'Candidate')
    email = data.get('email', 'email@example.com')
    phone = data.get('phone', '')
    website = data.get('website', '')
    github = data.get('github', '')
    linkedin = data.get('linkedin', '')
    company = data.get('companyName', 'Acme Corp')
    text = data.get('text', 'Dear Hiring Manager,\n\nI am excited to apply...')

    # Escape LaTeX special characters
    def escape_latex(val):
        if not val:
            return ""
        chars = {
            "\\": "\\textbackslash{}",
            "&": "\\&",
            "%": "\\%",
            "$": "\\$",
            "#": "\\#",
            "_": "\\_",
            "{": "\\{",
            "}": "\\}",
            "~": "\\textasciitilde{}",
            "^": "\\textasciicircum{}"
        }
        for k, v in chars.items():
            val = val.replace(k, v)
        return val

    esc_name = escape_latex(name)
    esc_email = escape_latex(email)
    esc_phone = escape_latex(phone)
    esc_website = escape_latex(website)
    esc_github = escape_latex(github)
    esc_linkedin = escape_latex(linkedin)
    esc_company = escape_latex(company)
    
    # Clean cover letter body of duplicate signature
    cleaned_text = clean_cover_letter_body(text, name)
    
    paragraphs = cleaned_text.split('\n')
    latex_paragraphs = []
    for p in paragraphs:
        p_clean = p.strip()
        if p_clean:
            latex_paragraphs.append(escape_latex(p_clean))
    
    body_content = "\n\n".join(latex_paragraphs)

    # Precomputed as plain variables (rather than nested f-strings inside the
    # template below) because a backslash inside an f-string expression part
    # is a SyntaxError on Python < 3.12.
    phone_line = f"\\\\ {esc_phone}" if esc_phone else ""
    linkedin_line = f"\\\\ \\href{{{esc_linkedin}}}{{LinkedIn}}" if esc_linkedin else ""
    github_line = f"\\\\ \\href{{{esc_github}}}{{GitHub}}" if esc_github else ""

    latex_template = f"""\\documentclass[11pt,a4paper]{{letter}}
\\usepackage[utf8]{{inputenc}}
\\usepackage[left=1in,right=1in,top=1in,bottom=1in]{{geometry}}
\\usepackage{{hyperref}}
\\usepackage{{xcolor}}

\\definecolor{{primaryColor}}{{HTML}}{{4F46E5}}

\\address{{
    \\textbf{{{esc_name}}} \\\\
    \\href{{mailto:{esc_email}}}{{{esc_email}}}
    {phone_line}
    {linkedin_line}
    {github_line}
}}

\\signature{{{esc_name}}}

\\begin{{document}}
\\begin{{letter}}{{Hiring Committee \\\\ {esc_company}}}

\\opening{{Dear Hiring Team,}}

{body_content}

\\closing{{Sincerely,}}
\\end{{letter}}
\\end{{document}}
"""

    mem_file = io.BytesIO(latex_template.encode('utf-8'))
    return send_file(
        mem_file,
        mimetype='text/plain',
        as_attachment=True,
        download_name=f"{name.replace(' ', '_')}_CoverLetter.tex"
    )

@app.route('/api/parse-resume', methods=['POST'])
def api_parse_resume():
    api_key = request.headers.get('X-Gemini-Key') or request.form.get('apiKey')
    
    if 'file' not in request.files:
        return jsonify({"error": "No file uploaded"}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "No selected file"}), 400

    filename = file.filename.lower()
    if not (filename.endswith('.pdf') or filename.endswith('.docx')):
        return jsonify({"error": "Only PDF and DOCX files are supported"}), 400

    try:
        file_bytes = file.read()
        parsed_data = parse_resume_file(api_key, file_bytes, filename)
        return jsonify(parsed_data), 200
    except Exception as e:
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500


@app.route('/api/scrape-url', methods=['POST'])
def api_scrape_url():
    api_key = request.headers.get('X-Gemini-Key') or (request.json or {}).get('apiKey')
    data = request.json or {}
    url = data.get('url', '').strip()
    
    if not url:
        return jsonify({"error": "Please provide a valid URL to scrape."}), 400

    try:
        import agentic_scraper
        result = agentic_scraper.genspark_scrape_url(url, api_key=api_key)
        return jsonify(result), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": f"Failed to scrape URL: {str(e)}"}), 500

@app.route('/api/ats-score', methods=['POST'])
def api_ats_score():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    resume_data = data.get('resumeData', {})
    job_description = data.get('jobDescription', '')

    if not api_key:
        return jsonify({"error": "Gemini API Key is missing. Add it in settings."}), 400
    if not resume_data or not job_description:
        return jsonify({"error": "Missing resumeData or jobDescription"}), 400

    try:
        score_data = evaluate_ats_score(api_key, resume_data, job_description)
        return jsonify(score_data), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/mock-coach', methods=['POST'])
def api_mock_coach():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    resume_data = data.get('resumeData', {})
    job_description = data.get('jobDescription', '')

    if not api_key:
        return jsonify({"error": "Gemini API Key is missing. Add it in settings."}), 400

    try:
        questions = generate_mock_questions(api_key, resume_data, job_description)
        return jsonify(questions), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/mock-coach/grade', methods=['POST'])
def api_mock_coach_grade():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    question = data.get('question', '')
    answer = data.get('answer', '')
    resume_data = data.get('resumeData', {})

    if not api_key:
        return jsonify({"error": "Gemini API Key is missing. Add it in settings."}), 400

    try:
        evaluation = grade_mock_answer(api_key, question, answer, resume_data)
        return jsonify(evaluation), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/practice-interview/ai-turn', methods=['POST'])
def api_practice_interview_ai_turn():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    
    # If api_key is missing, fall back to heuristic question solvers safely
    if not api_key:
        api_key = ''

    try:
        text = generate_voice_interview_turn(
            api_key=api_key,
            conversation=data.get('conversation', []),
            role=data.get('role', 'Software Engineer'),
            interview_type=data.get('interviewType', 'Technical'),
            difficulty=data.get('difficulty', 'Mid'),
            turn_number=data.get('turnNumber', 1),
            total_turns=data.get('totalTurns', 5),
            job_description=data.get('jobDescription', '')
        )
        return jsonify({"text": text}), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/practice-interview/final-feedback', methods=['POST'])
def api_practice_interview_final_feedback():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}

    # If api_key is missing, fall back to heuristic question solvers safely
    if not api_key:
        api_key = ''

    try:
        feedback = evaluate_voice_interview(
            api_key=api_key,
            conversation=data.get('conversation', []),
            role=data.get('role', 'Software Engineer'),
            interview_type=data.get('interviewType', 'Technical')
        )
        return jsonify(feedback), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/interview-buddy', methods=['POST'])
def api_interview_buddy():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    question = data.get('question', '')
    resume_data = data.get('resumeData', {})

    # If api_key is missing, fall back to heuristic question solvers safely
    if not api_key:
        api_key = ''

    try:
        hints = suggest_buddy_answer(api_key, question, resume_data)
        return jsonify(hints), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/assistant/chat', methods=['POST'])
def api_assistant_chat():
    api_key = request.headers.get('X-Gemini-Key') or (request.json or {}).get('apiKey') or os.environ.get('GEMINI_API_KEY', '')
    data = request.json or {}
    message = data.get('message', '')
    conversation = data.get('conversation', [])
    page_context = data.get('pageContext', {})

    try:
        result = generate_assistant_reply(api_key, message, conversation, page_context)
        return jsonify(result), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/career-write', methods=['POST'])
def api_career_write():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    resume_data = data.get('resumeData', {})
    template_type = data.get('templateType', '')
    extra_context = data.get('extraContext', '')
    passcode = request.headers.get('X-Passcode') or data.get('passcode', '')

    if not api_key:
        return jsonify({"error": "Gemini API Key is missing. Add it in settings."}), 400

    try:
        draft = generate_career_template(api_key, resume_data, template_type, extra_context, passcode)
        return jsonify(draft), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

# In-memory store for live auto-apply runs started via /api/auto-apply/start.
# Fine for a single-process local dev server (this app has no multi-worker
# deployment); an execution is small and short-lived (cleared implicitly by
# process restart), so no eviction logic is needed.
AUTO_APPLY_EXECUTIONS = {}
_auto_apply_executions_lock = threading.Lock()


def _fetch_job_description_text(job_url):
    """Best-effort plaintext snapshot of the job posting, used only as
    tailoring context. Many ATS postings render client-side, so a plain GET
    can come back thin or empty -- callers must treat this as optional."""
    try:
        resp = requests.get(job_url, timeout=8, headers={"User-Agent": "Mozilla/5.0"})
        from bs4 import BeautifulSoup
        soup = BeautifulSoup(resp.text, "html.parser")
        for tag in soup(["script", "style", "nav", "footer", "header"]):
            tag.decompose()
        text = re.sub(r"\n{3,}", "\n\n", soup.get_text("\n").strip())
        return text[:6000]
    except Exception:
        return ""


def _run_auto_apply_execution(execution_id, api_key, resume_data, resume_pdf_base64, job_url, mode, headed, resume_optimization_level):
    def update(**patch):
        with _auto_apply_executions_lock:
            AUTO_APPLY_EXECUTIONS[execution_id].update(patch)

    def append_log(msg):
        with _auto_apply_executions_lock:
            AUTO_APPLY_EXECUTIONS[execution_id]["log"].append(msg)
            AUTO_APPLY_EXECUTIONS[execution_id]["message"] = msg

    try:
        effective_resume_data = resume_data
        tailored_markdown = None

        # Always fetch the JD text (not just when tailoring is on) -- this
        # is what the live-apply page's "JD" tab and the review page show;
        # previously it only ran as tailoring context, so with tailoring off
        # the JD tab had nothing to show at all.
        update(stage="tailoring" if resume_optimization_level and resume_optimization_level != "off" else "applying", message="Reading the job posting...")
        append_log(f"Fetching job description from {job_url}...")
        job_description = _fetch_job_description_text(job_url)
        if job_description:
            update(jobDescription=job_description)
        else:
            append_log("Couldn't read the job posting page (many ATS pages render client-side and block plain GETs) -- continuing without it.")

        if resume_optimization_level and resume_optimization_level != "off":
            if job_description:
                try:
                    update(stage="tailoring", message="Tailoring your resume to this role...")
                    append_log("Tailoring resume against the job description (AI)...")
                    tailored = generate_tailored_resume(api_key, resume_data, job_description)
                    tailored_markdown = tailored.get("markdown") if isinstance(tailored, dict) else None
                    if tailored_markdown:
                        append_log("Tailored resume generated -- attached to this application's record.")
                        update(tailoredResumeMarkdown=tailored_markdown)
                except Exception as tailor_err:
                    append_log(f"Resume tailoring skipped ({tailor_err}) -- continuing with your existing resume.")
            else:
                append_log("No job description available -- continuing with your existing resume, untailored.")

        update(stage="applying", message="Opening the application...")
        result = submit_application_headless(
            api_key, effective_resume_data, job_url, mode,
            headed=headed, resume_pdf_base64=resume_pdf_base64,
            on_progress=lambda msg: append_log(msg),
        )
        if tailored_markdown:
            result["tailored_resume_markdown"] = tailored_markdown
        if job_description:
            result["job_description"] = job_description
        update(status="completed", stage="done", message="Done.", result=result)
    except Exception as e:
        import traceback
        traceback.print_exc()
        update(status="failed", stage="failed", message=str(e), error=str(e))


@app.route('/api/auto-apply/start', methods=['POST'])
def api_auto_apply_start():
    """Async counterpart to /api/auto-apply/submit: kicks off the same
    automation in a background thread and returns immediately with an id to
    poll via /api/auto-apply/status/<id> -- lets the frontend show real
    live progress (tailoring -> filling -> submitting) instead of staring
    at a blank spinner for the whole (often 30-90s) run."""
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey') or os.environ.get('GEMINI_API_KEY', '')
    data = request.json or {}
    resume_data = data.get('resumeData', {})
    resume_pdf_base64 = data.get('resumePdfBase64', '')
    job_url = data.get('jobUrl', '')
    mode = data.get('mode', 'hybrid')
    resume_optimization_level = data.get('resumeOptimizationLevel', 'off')

    if not job_url:
        return jsonify({"error": "Missing jobUrl"}), 400

    headed = bool(data.get('watchLive') is not False and (data.get('watchLive') or data.get('headed') or mode in ['live', 'hybrid', 'manual', 'auto']))
    # The Windows desktop-console launch path (see /api/auto-apply/submit)
    # needs its own subprocess-output-file wiring to stream progress, which
    # this first pass doesn't do -- live runs use the direct (non-console)
    # Playwright path so on_progress actually fires.
    headed = headed and sys.platform != "win32"

    # Auth is deliberately OPTIONAL here, unlike the per-user data routes
    # elsewhere in this file: this endpoint is also driven directly by local
    # test tooling (scratch/test_real_job.py and friends) that has no
    # Firebase session to present at all, and that testing capability is
    # what this whole codebase's regression discipline depends on. When a
    # valid token IS presented, the execution is tagged with the verified
    # owner so /status below can enforce it; when none is presented, the
    # execution has no owner and anyone can poll it -- exactly today's
    # behavior, preserved for the anonymous/local-tooling case.
    owner_uid = verify_request_user(request)

    execution_id = str(uuid.uuid4())
    with _auto_apply_executions_lock:
        AUTO_APPLY_EXECUTIONS[execution_id] = {
            "status": "running",
            "stage": "starting",
            "message": "Starting application...",
            "log": [],
            "result": None,
            "error": None,
            "tailoredResumeMarkdown": None,
            "startedAt": time.time(),
            "ownerUid": owner_uid,
        }

    thread = threading.Thread(
        target=_run_auto_apply_execution,
        args=(execution_id, api_key, resume_data, resume_pdf_base64, job_url, mode, headed, resume_optimization_level),
        daemon=True,
    )
    thread.start()
    return jsonify({"executionId": execution_id}), 200


@app.route('/api/auto-apply/status/<execution_id>', methods=['GET'])
def api_auto_apply_status(execution_id):
    with _auto_apply_executions_lock:
        execution = AUTO_APPLY_EXECUTIONS.get(execution_id)
        if not execution:
            return jsonify({"error": "Unknown execution id"}), 404
        # Enforced only when the execution actually has an owner (see the
        # comment in /api/auto-apply/start for why anonymous/no-owner
        # executions -- local test tooling -- stay open to anyone, matching
        # today's behavior for that case).
        owner_uid = execution.get("ownerUid")
        if owner_uid and verify_request_user(request) != owner_uid:
            return jsonify({"error": "Unauthorized"}), 401
        return jsonify(dict(execution)), 200


@app.route('/api/auto-apply/submit', methods=['POST'])
def api_auto_apply_submit():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey') or os.environ.get('GEMINI_API_KEY', '')
    data = request.json or {}
    resume_data = data.get('resumeData', {})
    resume_pdf_base64 = data.get('resumePdfBase64', '')
    job_url = data.get('jobUrl', '')
    mode = data.get('mode', 'hybrid')

    if not job_url:
        return jsonify({"error": "Missing jobUrl"}), 400

    try:
        headed = bool(data.get('watchLive') is not False and (data.get('watchLive') or data.get('headed') or mode in ['live', 'hybrid', 'manual', 'auto']))

        # On Windows, launch as an interactive desktop console subprocess so Microsoft Edge opens directly on user's active screen!
        if headed and sys.platform == "win32":
            import tempfile
            import subprocess
            import time

            input_tmp = os.path.join(tempfile.gettempdir(), f"auto_apply_input_{int(time.time()*1000)}.json")
            output_tmp = os.path.join(tempfile.gettempdir(), f"auto_apply_output_{int(time.time()*1000)}.json")

            config_payload = {
                "apiKey": api_key,
                "resumeData": resume_data,
                "resumePdfBase64": resume_pdf_base64,
                "jobUrl": job_url,
                "mode": mode
            }
            with open(input_tmp, 'w', encoding='utf-8') as f:
                json.dump(config_payload, f)

            cmd = [sys.executable, "backend/run_edge_gui_standalone.py", input_tmp, output_tmp]
            proc = subprocess.Popen(cmd, creationflags=subprocess.CREATE_NEW_CONSOLE)
            # Must exceed automation_engine's own review-hold wait
            # (AUTO_APPLY_REVIEW_HOLD_SECONDS) plus realistic navigation/fill
            # time, or this kills a browser the user is still reviewing.
            # These two used to drift independently (a fixed 120s here vs a
            # fixed 60s hold there) and could already collide on a slow page.
            proc.wait(timeout=AUTO_APPLY_REVIEW_HOLD_SECONDS + 90)

            if os.path.exists(output_tmp):
                with open(output_tmp, 'r', encoding='utf-8') as f:
                    result = json.load(f)
                try: os.remove(input_tmp)
                except: pass
                try: os.remove(output_tmp)
                except: pass
                return jsonify(result), 200

        result = submit_application_headless(api_key, resume_data, job_url, mode, headed=headed, resume_pdf_base64=resume_pdf_base64)
        return jsonify(result), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

_job_index = None
_ATS_LABELS = {"greenhouse": "Greenhouse", "lever": "Lever", "ashby": "Ashby", "workday": "Workday",
               "smartrecruiters": "SmartRecruiters", "workable": "Workable", "recruitee": "Recruitee",
               "jsonld": "Company site"}


def get_job_index():
    """The local job index (backend/data/job_index.sqlite3), filled by
    `python -m job_index crawl`. None until it holds open postings."""
    global _job_index
    if _job_index is None:
        from job_index import Store, DEFAULT_DB
        if not DEFAULT_DB.exists():
            return None
        _job_index = Store(DEFAULT_DB)
    return _job_index if _job_index.stats()["open_postings"] else None


def _index_job_to_card(row, skills_list):
    """An index posting in the shape the dashboard's job cards use."""
    text = f"{row['title']} {row.get('description') or ''}".lower()
    matched = [s for s in skills_list if re.search(r"(?<![a-z0-9])" + re.escape(s) + r"(?![a-z0-9])", text)]
    description = row.get("description") or ""
    return {
        "id": f"{row['ats']}_{row['external_id']}",
        "title": row["title"],
        "company": row.get("company") or row["token"],
        "location": row.get("location") or ("Remote" if row.get("remote") else "Not specified"),
        "remote": row.get("remote"),
        "url": row.get("url") or "",
        "applyUrl": row.get("apply_url") or row.get("url") or "",
        "postedAt": row.get("posted_at") or "",
        "department": row.get("department") or "",
        "employmentType": row.get("employment_type") or "",
        "source": _ATS_LABELS.get(row["ats"], row["ats"]),
        "salary": row.get("salary") or "N/A",
        "logo": "",
        "tags": [row["ats"], "apply"],
        "description": description[:600] + ("..." if len(description) > 600 else ""),
        "matchedSkills": matched,
        "matchScore": _skill_match_score(matched, skills_list),
    }


def _skill_match_score(matched, skills_list):
    """How many of the candidate's skills a posting mentions, as a percent.
    None without skills: a score with nothing behind it would only mislead.
    Ten matching skills count as a full match (no posting lists them all)."""
    if not skills_list:
        return None
    return round(100 * len(matched) / min(len(skills_list), 10))


# A big employer (NVIDIA lists 2,000+ jobs) would otherwise fill a whole page.
MAX_PER_COMPANY_FIRST_PASS = 2


def _spread_companies(rows, limit, per_company=MAX_PER_COMPANY_FIRST_PASS):
    """Keeps search order, but at most `per_company` postings from one
    company until every other company has had its turn."""
    first, rest, seen = [], [], {}
    for r in rows:
        key = (r.get("company") or r.get("token") or "").lower()
        seen[key] = seen.get(key, 0) + 1
        (first if seen[key] <= per_company else rest).append(r)
    return (first + rest)[:limit]


def search_job_index(index, query, location="", skills="", remote=None, days=None, limit=30, offset=0):
    loc = (location or "").strip()
    if loc.lower() == "remote":  # the dashboard's default location means "remote jobs"
        loc, remote = "", True
    # The first page draws from a wider pool so it can show many companies.
    pool = limit * 5 if offset == 0 else limit
    rows = index.search(query, location=loc or None, remote=remote, posted_within_days=days,
                        limit=pool, offset=offset)
    if offset == 0:
        rows = _spread_companies(rows, limit)
    skills_list = [s.strip().lower() for s in (skills or "").split(",") if s.strip()]
    return [_index_job_to_card(r, skills_list) for r in rows]


@app.route('/api/jobs/search', methods=['GET'])
def api_jobs_search():
    """Search the local job index: q, location, remote=1, days, skills, limit, offset."""
    index = get_job_index()
    if index is None:
        return jsonify({"error": "The job index is empty. Run: python -m job_index seed && python -m job_index crawl"}), 503
    try:
        limit = max(1, min(int(request.args.get('limit', 30)), 100))
        offset = max(0, int(request.args.get('offset', 0)))
        days = int(request.args['days']) if request.args.get('days') else None
    except ValueError:
        return jsonify({"error": "limit, offset and days must be numbers"}), 400
    remote = True if request.args.get('remote') in ('1', 'true') else None
    jobs = search_job_index(index, request.args.get('q', ''), request.args.get('location', ''),
                            request.args.get('skills', ''), remote=remote, days=days, limit=limit, offset=offset)
    return jsonify({"jobs": jobs, "stats": index.stats()}), 200


@app.route('/api/search-jobs', methods=['GET'])
def api_search_jobs():
    query = request.args.get('query', '')
    location = request.args.get('location', 'Remote')
    skills = request.args.get('skills', '')

    # Set default values if query is empty
    if not query:
        query = "Software Engineer"
    if not location:
        location = "Remote"

    try:
        print(f"[API] Searching jobs for query: '{query}' at location: '{location}'")

        # The local job index (thousands of boards, refreshed by the crawler,
        # with descriptions) when it has been built; otherwise the live
        # fetch of the curated boards below.
        index = get_job_index()
        if index is not None:
            return jsonify(search_job_index(index, query, location, skills)), 200

        # Real postings from companies' own Greenhouse/Lever/Ashby boards --
        # platforms this product's autofill engine actually supports --
        # instead of LinkedIn/Indeed HTML scraping. Those always link to
        # LinkedIn's or Indeed's own apply page, neither of which autofill
        # targets, so a candidate could "find" a job here that autofill then
        # couldn't fill. See job_discovery.py's search_seed_company_jobs for
        # why this isn't a live company directory (none exists for free).
        all_jobs = search_seed_company_jobs(query)
        for job in all_jobs:
            job["logo"] = ""
            job["salary"] = "N/A"
            job["tags"] = [job.get("source", "").lower(), "apply"]

        # Calculate Personalized Match Score
        skills_list = [s.strip().lower() for s in skills.split(',') if s.strip()]
        
        for job in all_jobs:
            title_lower = job.get('title', '').lower()
            company_lower = job.get('company', '').lower()
            
            # Base match starts at 70%
            match_score = 70
            
            matched_skills = []
            if skills_list:
                for skill in skills_list:
                    if skill in title_lower or skill in company_lower:
                        match_score += 8
                        matched_skills.append(skill)
            
            # Cap score at 98%
            if match_score > 98:
                match_score = 98
                
            job['matchScore'] = match_score
            job['matchedSkills'] = matched_skills
            job['description'] = f"Personalized listing fetched from {job.get('source')} for role '{query}' at location '{location}'."
            
        # Sort by match score descending within each source, then round-robin
        # across sources for the final 30 -- Greenhouse alone regularly
        # returns 1000+ raw matches vs. a few hundred for Lever/Ashby (more
        # seed companies, same as real-world market share), so a plain global
        # sort/slice leaves the 30-result page entirely Greenhouse and
        # defeats the point of searching multiple ATS platforms at all.
        by_source = {}
        for job in all_jobs:
            by_source.setdefault(job.get('source', ''), []).append(job)
        for jobs in by_source.values():
            jobs.sort(key=lambda x: x.get('matchScore', 70), reverse=True)

        interleaved = []
        source_lists = list(by_source.values())
        i = 0
        while len(interleaved) < 30 and i < max((len(jobs) for jobs in source_lists), default=0):
            for jobs in source_lists:
                if i < len(jobs):
                    interleaved.append(jobs[i])
                    if len(interleaved) >= 30:
                        break
            i += 1

        return jsonify(interleaved[:30]), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/tailor-resume', methods=['POST'])
def api_tailor_resume():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    resume_data = data.get('resumeData', {})
    job_description = data.get('jobDescription', '')

    # If api_key is missing, fall back to heuristic question solvers safely
    if not api_key:
        api_key = ''
    if not resume_data or not job_description:
        return jsonify({"error": "Missing resumeData or jobDescription"}), 400

    try:
        tailored = generate_tailored_resume(api_key, resume_data, job_description)
        return jsonify(tailored), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/generate-latex-resume', methods=['POST'])
def api_generate_latex_resume():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    resume_data = data.get('resumeData', {})
    job_description = data.get('jobDescription', '')
    latex_template = data.get('latexTemplate', '')

    if not api_key:
        return jsonify({"error": "Gemini API Key is missing. Add it in settings."}), 400

    try:
        from ai_engine import generate_latex_resume
        result = generate_latex_resume(api_key, resume_data, job_description, latex_template)
        return jsonify(result), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/rewrite-section', methods=['POST'])
def api_rewrite_section():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    section_type = data.get('sectionType', '')
    original_text = data.get('originalText', '')
    job_description = data.get('jobDescription', '')
    custom_instruction = data.get('customInstruction', '')

    if not api_key:
        return jsonify({"error": "Gemini API Key is missing. Add it in settings."}), 400

    try:
        from ai_engine import rewrite_section
        result = rewrite_section(api_key, section_type, original_text, job_description, custom_instruction)
        return jsonify(result), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/generate-resume-pdf', methods=['POST'])
def api_generate_resume_pdf():
    data = request.json or {}
    name = data.get('name', 'Candidate')
    html_content = data.get('htmlContent', '')

    if not html_content:
        return jsonify({"error": "HTML content is empty."}), 400

    import io
    pdf_bytes = b""
    try:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page()
            page.set_content(html_content)
            pdf_bytes = page.pdf(
                format="A4",
                print_background=True,
                margin={
                    "top": "0.4in",
                    "bottom": "0.4in",
                    "left": "0.4in",
                    "right": "0.4in"
                }
            )
            browser.close()
    except Exception as e:
        print(f"[PDF Compiler Error] Failed compiling resume: {e}")
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

    mem_file = io.BytesIO(pdf_bytes)
    return send_file(
        mem_file,
        mimetype='application/pdf',
        as_attachment=True,
        download_name=f"{name.replace(' ', '_')}_Resume.pdf"
    )

@app.route('/api/generate-outreach', methods=['POST'])
def api_generate_outreach():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    resume_data = data.get('resumeData', {})
    contact_name = data.get('contactName', '')
    contact_title = data.get('contactTitle', '')
    contact_about = data.get('contactAbout', '')
    passcode = request.headers.get('X-Passcode') or data.get('passcode', '')

    if not api_key:
        return jsonify({"error": "Gemini API Key is missing. Add it in settings."}), 400

    try:
        from ai_engine import generate_personalized_outreach
        result = generate_personalized_outreach(api_key, resume_data, contact_name, contact_title, contact_about, passcode)
        return jsonify(result), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/parse-job-details', methods=['POST'])
def api_parse_job_details():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    page_text = data.get('pageText', '')
    url = data.get('url', '')

    # If api_key is missing, fall back to heuristic question solvers safely
    if not api_key:
        api_key = ''
    if not page_text:
        return jsonify({"error": "No page content provided."}), 400

    try:
        from ai_engine import parse_job_details
        result = parse_job_details(api_key, page_text, url)
        return jsonify(result), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/enhance-section', methods=['POST'])
def api_enhance_section():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    section_name = data.get('sectionName', 'summary')
    text_to_enhance = data.get('textToEnhance', '')
    job_description = data.get('jobDescription', '')

    # If api_key is missing, fall back to heuristic question solvers safely
    if not api_key:
        api_key = ''
    if not text_to_enhance:
        return jsonify({"error": "No text provided to enhance."}), 400

    try:
        versions = enhance_section(api_key, section_name, text_to_enhance, job_description)
        return jsonify({"versions": versions}), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

from recruiter_sourcing import source_candidates_headless

@app.route('/api/recruiter/search-candidates', methods=['POST'])
def api_recruiter_search_candidates():
    data = request.json or {}
    role = data.get('role', 'Fullstack Engineer')
    skills = data.get('skills', ['React', 'Python', 'AWS'])
    min_exp = data.get('minExp', '3+')
    location = data.get('location', 'San Francisco')
    platform = data.get('platform', 'github')

    try:
        candidates = source_candidates_headless(role, skills, min_exp, location, platform)
        return jsonify({"candidates": candidates}), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        import traceback; traceback.print_exc(); return jsonify({"error": str(e)}), 500

@app.route('/api/recruiter/generate-outreach', methods=['POST'])
def api_recruiter_generate_outreach():
    api_key = request.headers.get('X-Gemini-Key') or request.json.get('apiKey')
    data = request.json or {}
    candidate = data.get('candidate', {})
    role = data.get('role', 'Software Engineer')
    company_name = data.get('companyName', 'Our Engineering Team')

    cand_name = candidate.get('name', 'Candidate')
    cand_title = candidate.get('title', 'Engineer')
    cand_skills = ', '.join(candidate.get('skills', ['Software Development']))

    if api_key:
        try:
            from ai_engine import generate_with_gemini
            prompt = f"Write a professional, personalized recruiter outreach email/LinkedIn message to candidate {cand_name} for the role of {role} at {company_name}. Candidate background: {cand_title}, skilled in {cand_skills}. Keep it concise, engaging, and professional."
            outreach_text = generate_with_gemini(api_key, prompt)
            return jsonify({"outreachMessage": outreach_text}), 200
        except Exception as e:
            print(f"[Outreach Generator] Gemini API error: {e}")

    # Check Hugging Face API
    hf_key = request.headers.get('X-HuggingFace-Key') or data.get('hfApiKey') or os.environ.get('HUGGINGFACE_API_KEY')
    if hf_key:
        try:
            hf_outreach = huggingface_engine.hf_generate_outreach(hf_key, cand_name, cand_title, cand_skills, role, company_name)
            return jsonify({"outreachMessage": hf_outreach}), 200
        except Exception as e:
            print(f"[Outreach Generator] Hugging Face error: {e}")

    # Fallback template if no API key
    fallback_msg = f"""Hi {cand_name},

I was really impressed by your background as a {cand_title} and your expertise in {cand_skills}.

We are currently scaling our engineering team at {company_name} and are looking for a {role} to lead key technical initiatives. Based on your experience, I think you'd be a fantastic fit.

Would you be open for a quick 15-minute introductory call this week?

Best regards,
Recruiting Team @ {company_name}"""
    return jsonify({"outreachMessage": fallback_msg}), 200

@app.route('/api/huggingface/test-connection', methods=['POST'])
def test_huggingface_connection():
    data = request.get_json() or {}
    hf_key = request.headers.get('X-HuggingFace-Key') or data.get('hfApiKey') or os.environ.get('HUGGINGFACE_API_KEY')
    if not hf_key:
        return jsonify({"success": False, "error": "Hugging Face API token missing"}), 400

    res = huggingface_engine.verify_hf_token(hf_key)
    if res.get("success"):
        return jsonify(res), 200
    else:
        return jsonify(res), 400


_PROXY_RATE_LIMIT = {}  # client_ip -> [timestamp, ...]
_PROXY_RATE_LIMIT_MAX = 20
_PROXY_RATE_LIMIT_WINDOW_SEC = 60

def _proxy_rate_limited(client_ip):
    now = time.time()
    recent = [t for t in _PROXY_RATE_LIMIT.get(client_ip, []) if now - t < _PROXY_RATE_LIMIT_WINDOW_SEC]
    recent.append(now)
    _PROXY_RATE_LIMIT[client_ip] = recent
    return len(recent) > _PROXY_RATE_LIMIT_MAX

def _is_private_or_reserved_ip(ip_str):
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return True  # unparseable -> treat as unsafe
    return (
        ip.is_private or ip.is_loopback or ip.is_link_local
        or ip.is_reserved or ip.is_multicast or ip.is_unspecified
    )

def _validate_proxy_target(url):
    """
    SSRF guard for the job-page proxy: resolves the URL's hostname and
    rejects it if any resolved IP is private/internal/link-local. Checking
    the DNS-resolved address (not just the hostname string) is what actually
    stops this being used to reach cloud metadata endpoints, localhost, or
    internal services -- a hostname-string allowlist alone wouldn't catch a
    hostname that simply resolves to an internal IP.
    """
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        return False, "Only http/https URLs are allowed."
    if not parsed.hostname:
        return False, "Invalid URL."
    try:
        addrinfo = socket.getaddrinfo(parsed.hostname, None)
    except socket.gaierror:
        return False, "Could not resolve host."
    for _, _, _, _, sockaddr in addrinfo:
        if _is_private_or_reserved_ip(sockaddr[0]):
            return False, "Refusing to proxy a request to a private/internal address."
    return True, None

def _safe_fetch_for_proxy(url, headers, max_redirects=3):
    """
    Fetches with redirects followed manually (not via requests'
    allow_redirects=True) so EVERY hop gets re-validated -- otherwise an
    initially-valid public URL could 302 to an internal address and bypass
    the SSRF check entirely.
    """
    for _ in range(max_redirects + 1):
        is_valid, err = _validate_proxy_target(url)
        if not is_valid:
            raise ValueError(err)
        res = requests.get(url, headers=headers, timeout=8, allow_redirects=False)
        if res.status_code in (301, 302, 303, 307, 308) and res.headers.get('Location'):
            url = urljoin(url, res.headers['Location'])
            continue
        return res, url
    raise ValueError("Too many redirects.")

@app.route('/api/proxy-job-page', methods=['GET'])
def proxy_job_page():
    url = request.args.get('url')
    if not url:
        return jsonify({"error": "Missing url parameter"}), 400

    client_ip = request.headers.get('X-Forwarded-For', request.remote_addr or 'unknown').split(',')[0].strip()
    if _proxy_rate_limited(client_ip):
        return jsonify({"error": "Too many requests. Please slow down."}), 429

    try:
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Referer': url
        }
        res, final_url = _safe_fetch_for_proxy(url, headers)
        html = res.text

        parsed = urlparse(final_url)

        ext_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '../extension/content.js'))
        with open(ext_path, 'r', encoding='utf-8') as f:
            script_code = f.read()

            spa_router_override = '<script>(function() { try { var realPath = "' + parsed.path + '"; if (window.history && window.history.replaceState) { window.history.replaceState(null, "", realPath); } } catch(e) {} })();</script>'

        script_tag = spa_router_override + "\n<script>\n" + script_code + "\n</script>"
        base_tag = f'<base href="{final_url}" />'

        m = re.search(r'<head[^>]*>', html, flags=re.IGNORECASE)
        if m:
            idx = m.end()
            html = html[:idx] + base_tag + script_tag + html[idx:]
        else:
            m2 = re.search(r'<body[^>]*>', html, flags=re.IGNORECASE)
            if m2:
                idx = m2.end()
                html = html[:idx] + script_tag + html[idx:]
            else:
                html = base_tag + script_tag + html

        return Response(html, mimetype='text/html')
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/vault/encrypt', methods=['POST'])
def api_vault_encrypt():
    if not verify_request_user(request):
        return jsonify({"error": "Unauthorized"}), 401
    data = request.json or {}
    fields = data.get('fields')
    if not isinstance(fields, dict):
        return jsonify({"error": "Missing fields object"}), 400
    try:
        return jsonify({"fields": vault.encrypt_fields(fields)}), 200
    except RuntimeError as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/vault/decrypt', methods=['POST'])
def api_vault_decrypt():
    if not verify_request_user(request):
        return jsonify({"error": "Unauthorized"}), 401
    data = request.json or {}
    fields = data.get('fields')
    if not isinstance(fields, dict):
        return jsonify({"error": "Missing fields object"}), 400
    try:
        return jsonify({"fields": vault.decrypt_fields(fields)}), 200
    except RuntimeError as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/job-watchlist', methods=['GET'])
def api_job_watchlist_get():
    user_id = verify_request_user(request)
    if not user_id:
        return jsonify({"error": "Unauthorized"}), 401
    try:
        from firestore_client import get_watchlist
        return jsonify(get_watchlist(user_id)), 200
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/job-watchlist/add', methods=['POST'])
def api_job_watchlist_add():
    user_id = verify_request_user(request)
    if not user_id:
        return jsonify({"error": "Unauthorized"}), 401
    data = request.json or {}
    company_input = data.get('companyInput', '').strip()
    if not company_input:
        return jsonify({"error": "Missing companyInput"}), 400
    try:
        import uuid
        from job_discovery import resolve_ats_board
        from firestore_client import add_to_watchlist
        resolved = resolve_ats_board(company_input)
        if not resolved:
            return jsonify({"error": f"Couldn't find a Greenhouse, Lever, or Ashby job board for '{company_input}'. Try pasting the exact career-page URL instead."}), 404
        entry = {
            "id": str(uuid.uuid4()),
            "name": resolved["companyName"],
            "atsType": resolved["atsType"],
            "boardToken": resolved["boardToken"],
            "addedAt": time.time(),
        }
        watchlist = add_to_watchlist(user_id, entry)
        return jsonify({"watchlist": watchlist, "resolved": resolved}), 200
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/job-watchlist/<company_id>', methods=['DELETE'])
def api_job_watchlist_remove(company_id):
    user_id = verify_request_user(request)
    if not user_id:
        return jsonify({"error": "Unauthorized"}), 401
    try:
        from firestore_client import remove_from_watchlist
        return jsonify(remove_from_watchlist(user_id, company_id)), 200
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/discover-jobs/feed', methods=['GET'])
def api_discover_jobs_feed():
    user_id = verify_request_user(request)
    if not user_id:
        return jsonify({"error": "Unauthorized"}), 401
    try:
        from firestore_client import get_feed
        limit = int(request.args.get('limit', 100))
        return jsonify(get_feed(user_id, limit=limit)), 200
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/discover-jobs/run-for-user', methods=['POST'])
def api_discover_jobs_run_for_user():
    # Manual "Check Now" button in the UI -- scoped to just the calling
    # user's own watchlist, so (unlike /run) it's safe without the shared
    # scheduler secret.
    user_id = verify_request_user(request)
    if not user_id:
        return jsonify({"error": "Unauthorized"}), 401
    try:
        from firestore_client import get_watchlist, filter_new_jobs
        from job_discovery import fetch_company_jobs

        companies = get_watchlist(user_id)
        new_count = 0
        for company in companies:
            jobs = fetch_company_jobs(company['atsType'], company['boardToken'], company['name'])
            new_count += len(filter_new_jobs(user_id, jobs))
        return jsonify({"companiesChecked": len(companies), "newJobsFound": new_count}), 200
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/discover-jobs/mark-applied', methods=['POST'])
def api_discover_jobs_mark_applied():
    user_id = verify_request_user(request)
    if not user_id:
        return jsonify({"error": "Unauthorized"}), 401
    data = request.json or {}
    job_id = data.get('jobId')
    if not job_id:
        return jsonify({"error": "Missing jobId"}), 400
    try:
        from firestore_client import mark_job_applied
        mark_job_applied(user_id, job_id)
        return jsonify({"success": True}), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 404
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/discover-jobs/run', methods=['POST'])
def api_discover_jobs_run():
    # Triggered by Cloud Scheduler, not the browser -- no per-user session to
    # check, so it's gated by a shared secret instead. Configure the SAME
    # value as the DISCOVERY_SECRET env var on this service and as a custom
    # header on the Scheduler job; without a secret configured at all, this
    # refuses to run rather than silently operating unauthenticated.
    expected_secret = os.environ.get('DISCOVERY_SECRET')
    if not expected_secret:
        return jsonify({"error": "DISCOVERY_SECRET is not configured on the server"}), 500
    if request.headers.get('X-Discovery-Secret') != expected_secret:
        return jsonify({"error": "Unauthorized"}), 401

    try:
        from firestore_client import get_all_watchlist_users, get_watchlist, filter_new_jobs
        from job_discovery import fetch_company_jobs

        summary = {}
        for user_id in get_all_watchlist_users():
            companies = get_watchlist(user_id)
            new_count = 0
            for company in companies:
                jobs = fetch_company_jobs(company['atsType'], company['boardToken'], company['name'])
                new_jobs = filter_new_jobs(user_id, jobs)
                new_count += len(new_jobs)
            summary[user_id] = {"companiesChecked": len(companies), "newJobsFound": new_count}

        return jsonify({"usersProcessed": len(summary), "summary": summary}), 200
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/inbox/alias', methods=['GET'])
def api_inbox_alias():
    user_id = verify_request_user(request)
    if not user_id:
        return jsonify({"error": "Unauthorized"}), 401
    candidate_name = request.args.get('candidateName', '')
    try:
        from firestore_client import get_or_create_inbox_alias
        alias = get_or_create_inbox_alias(user_id, candidate_name)
        return jsonify({"alias": alias}), 200
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/inbox/messages', methods=['GET'])
def api_inbox_messages():
    user_id = verify_request_user(request)
    if not user_id:
        return jsonify({"error": "Unauthorized"}), 401
    category = request.args.get('category')
    try:
        from firestore_client import get_inbox_messages
        messages = get_inbox_messages(user_id, category=category)
        return jsonify({"messages": messages}), 200
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/inbox/receive', methods=['POST'])
def api_inbox_receive():
    # Inbound-email providers (SendGrid Inbound Parse, Mailgun Routes) POST
    # here on every message sent to the configured domain -- there's no
    # per-user session, and most of these providers can't attach custom
    # headers to the webhook call, so the shared secret is a query param
    # embedded directly in the webhook URL you configure with the provider
    # (…/api/inbox/receive?secret=<value>), not a header. Configure the SAME
    # value as the INBOX_SECRET env var; without one configured, this
    # refuses to run rather than silently accepting unauthenticated mail.
    expected_secret = os.environ.get('INBOX_SECRET')
    if not expected_secret:
        return jsonify({"error": "INBOX_SECRET is not configured on the server"}), 500
    if request.args.get('secret') != expected_secret:
        return jsonify({"error": "Unauthorized"}), 401

    try:
        from firestore_client import get_db
        # SendGrid's Inbound Parse posts multipart/form-data with these
        # field names; Mailgun's Routes use different field names ('sender',
        # 'body-plain') -- accept either so switching providers later
        # doesn't require a code change here, just re-pointing the webhook.
        form = request.form
        to_addr = form.get('to') or form.get('recipient') or ''
        from_addr = form.get('from') or form.get('sender') or ''
        subject = form.get('subject', '')
        body_text = form.get('text') or form.get('body-plain') or ''

        alias_match = re.search(r'([\w.+-]+@[\w.-]+)', to_addr)
        alias = alias_match.group(1).lower() if alias_match else None
        if not alias:
            return jsonify({"error": "Could not parse a recipient address from the payload"}), 400

        # Reverse-lookup: find which uid this alias belongs to. user_settings
        # is small (one doc per user with an alias), so a direct query on the
        # indexed field is fine -- no need for a separate alias->uid index
        # collection at this scale.
        matches = list(get_db().collection("user_settings").where("inboxAlias", "==", alias).limit(1).stream())
        if not matches:
            return jsonify({"error": f"No user found for alias {alias}"}), 404
        user_id = matches[0].id

        api_key = request.headers.get('X-Gemini-Key') or os.environ.get('GEMINI_API_KEY', '')
        category = classify_inbox_message(api_key, subject, body_text)

        from firestore_client import store_inbox_message
        message_id = store_inbox_message(user_id, {
            "from": from_addr,
            "subject": subject,
            "bodyText": body_text,
            "category": category,
        })
        return jsonify({"success": True, "messageId": message_id, "category": category}), 200
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    # Local dev only. In Cloud Run, gunicorn imports `app` directly (see Dockerfile)
    # and debug mode / the Flask dev server are never used.
    port = int(os.environ.get('PORT', 5005))
    app.run(host='0.0.0.0', port=port, debug=True, use_reloader=False)
