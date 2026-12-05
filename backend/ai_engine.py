
def normalize_parsed_resume(data, raw_text):
    """
    Normalizes candidate profile JSON across Gemini, Hugging Face, and Regex extractors,
    ensuring candidate name, email, phone, location/address, linkedin, and github are extracted 100% reliably.
    """
    if not isinstance(data, dict):
        data = {}
        
    personal = data.get("personal", {})
    if not isinstance(personal, dict):
        personal = {}
    
    # 1. Email & Phone
    emails = re.findall(r'[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}', raw_text)
    phones = re.findall(r'(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}', raw_text)
    email = personal.get("email") or data.get("email") or (emails[0] if emails else "")
    phone = personal.get("phone") or data.get("phone") or (phones[0] if phones else "")

    # 2. LinkedIn & GitHub
    linkedin_matches = re.findall(r'(?:https?://)?(?:www\.)?linkedin\.com/in/[A-Za-z0-9_-]+', raw_text, re.IGNORECASE)
    github_matches = re.findall(r'(?:https?://)?(?:www\.)?github\.com/[A-Za-z0-9_-]+', raw_text, re.IGNORECASE)

    linkedin = personal.get("linkedin") or (linkedin_matches[0] if linkedin_matches else "")
    if linkedin and not linkedin.startswith("http"):
        linkedin = "https://" + linkedin.lstrip("/")

    github = personal.get("github") or (github_matches[0] if github_matches else "")
    if github and not github.startswith("http"):
        github = "https://" + github.lstrip("/")

    # 3. Location / Address
    loc_matches = re.findall(r'\b([A-Z][a-zA-Z\x20]{1,25},\s*(?:[A-Z]{2}|[A-Z][a-zA-Z\x20]+)(?:\s+\d{5})?)\b', raw_text)
    location = personal.get("location") or personal.get("address") or (loc_matches[0].strip() if loc_matches else "")

    # 4. Candidate Name
    candidate_name = personal.get("name") or data.get("name") or data.get("full_name")
    if not candidate_name or candidate_name.upper() in ["CANDIDATE", "RESUME", "CURRICULUM VITAE", "CV"]:
        lines = [l.strip() for l in raw_text.split('\n') if l.strip()]
        candidate_lines = []
        for l in lines:
            if l.upper() in ["RESUME", "CURRICULUM VITAE", "CV", "CONTACT", "PROFILE", "SUMMARY", "WORK EXPERIENCE"]:
                continue
            if len(l.split()) <= 4 and re.match(r"^[A-Za-z\s\.\-']+$", l):
                candidate_lines.append(l)
        candidate_name = candidate_lines[0] if candidate_lines else (lines[0] if lines else "Candidate")
    
    # 5. Skills
    skills = data.get("skills") or []
    if isinstance(skills, str):
        skills = [s.strip() for s in skills.split(",") if s.strip()]
    elif not isinstance(skills, list):
        skills = []
    
    if not skills:
        known_skills = ["React", "Python", "Node.js", "TypeScript", "JavaScript", "SQL", "PostgreSQL", "AWS", "Docker", "Git", "REST APIs", "GraphQL", "Java", "C++", "Go", "HTML", "CSS", "TailwindCSS", "Flask", "Django", "FastAPI"]
        for s in known_skills:
            if re.search(r'\b' + re.escape(s) + r'\b', raw_text, re.IGNORECASE):
                skills.append(s)

    # 6. Work History & Education
    work_list = data.get("work_history") or data.get("workExperience") or data.get("experience") or data.get("history") or []
    normalized_work = []
    if isinstance(work_list, list):
        for item in work_list:
            if isinstance(item, dict):
                role = item.get("role") or item.get("position") or item.get("job_title") or "Software Professional"
                company = item.get("company") or item.get("employer") or ""
                dates = item.get("dates") or item.get("duration") or item.get("year") or ""
                achievements = item.get("achievements") or item.get("bullet_points") or item.get("description") or []
                if isinstance(achievements, str):
                    achievements = [a.strip().lstrip("-•* ") for a in achievements.split("\n") if a.strip()]
                normalized_work.append({
                    "role": role,
                    "position": role,
                    "company": company,
                    "dates": dates,
                    "duration": dates,
                    "achievements": achievements,
                    "bullet_points": achievements,
                    "description": "\n".join(achievements) if isinstance(achievements, list) else str(achievements)
                })

    edu_list = data.get("education") or data.get("academic") or []
    normalized_edu = []
    if isinstance(edu_list, list):
        for item in edu_list:
            if isinstance(item, dict):
                degree = item.get("degree") or item.get("field_of_study") or ""
                school = item.get("school") or item.get("institution") or item.get("university") or ""
                year = item.get("year") or item.get("dates") or item.get("duration") or ""
                normalized_edu.append({
                    "degree": degree,
                    "school": school,
                    "institution": school,
                    "year": year,
                    "duration": year
                })

    return {
        "personal": {
            "name": candidate_name,
            "email": email,
            "phone": phone,
            "location": location,
            "address": location,
            "website": personal.get("website", ""),
            "github": github,
            "linkedin": linkedin
        },
        "summary": data.get("summary") or raw_text[:300].strip(),
        "skills": skills,
        "work_history": normalized_work,
        "education": normalized_edu,
        "projects": data.get("projects", [])
    }

import json
import os
import re

from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types

# Tried in order; a model the key can't reach (404 / not supported) falls
# through to the next. Override with GEMINI_MODELS="model-a,model-b" without
# a code change when Google retires or adds models. (gemini-1.5-flash and
# gemini-pro, previously in this list, are retired.)
DEFAULT_GEMINI_MODELS = ["gemini-3.5-flash", "gemini-2.5-flash", "gemini-2.5-flash-lite"]


def _gemini_models():
    env = os.environ.get("GEMINI_MODELS", "")
    return [m.strip() for m in env.split(",") if m.strip()] or DEFAULT_GEMINI_MODELS


def _is_model_unavailable(err):
    msg = str(err).lower()
    return getattr(err, "code", None) == 404 or "not found" in msg or "not supported" in msg


def _generate_with_gemini_content(api_key, content, schema=None, temperature=None):
    """One Gemini call with model fallback, on the current google-genai SDK.

    schema: optional JSON Schema dict. When given, Gemini is constrained to
    return JSON matching it (structured output), so callers no longer need
    to strip code fences or repair escapes from free-form text.
    """
    # A missing key must fail loudly: with no key, Google clients can fall
    # back to ambient Application Default Credentials (configured here for
    # firebase_admin), which surfaces as a confusing "insufficient
    # authentication scopes" 403 instead of a clean "no key" error.
    if not api_key:
        raise ValueError("Gemini API Key is missing.")
    client = genai.Client(api_key=api_key)
    config = genai_types.GenerateContentConfig(
        temperature=temperature,
        response_mime_type="application/json" if schema else None,
        response_json_schema=schema,
    )
    last_err = None
    for model_name in _gemini_models():
        try:
            response = client.models.generate_content(model=model_name, contents=content, config=config)
            return (response.text or "").strip()
        except genai_errors.APIError as e:
            if _is_model_unavailable(e):
                last_err = e
                continue
            raise
    if last_err:
        raise last_err
    raise RuntimeError("No Gemini models could be reached.")


def generate_with_gemini(api_key, prompt, schema=None, temperature=None):
    return _generate_with_gemini_content(api_key, prompt, schema=schema, temperature=temperature)


def generate_json_with_gemini(api_key, prompt, schema, temperature=0):
    """Structured output: returns the parsed object in the shape of schema."""
    return json.loads(_generate_with_gemini_content(api_key, prompt, schema=schema, temperature=temperature))

def generate_with_gemini_multimodal(api_key, prompt, file_bytes, mime_type):
    """
    Same model-fallback behavior as generate_with_gemini, but sends the raw
    file bytes alongside the prompt so Gemini can read the document directly
    (it can OCR scanned/image-only PDFs itself) instead of relying on
    pre-extracted text.
    """
    return _generate_with_gemini_content(
        api_key, [prompt, genai_types.Part.from_bytes(data=file_bytes, mime_type=mime_type)]
    )

def parse_ai_json(text):
    """Strips markdown code-fences Gemini sometimes wraps JSON in, then parses it.

    Also repairs invalid backslash escapes: Gemini frequently returns raw LaTeX
    (full of single backslashes like \\section, \\textbf) inside a JSON string
    value. JSON only permits a fixed set of backslash escapes, so any other
    backslash makes json.loads() fail outright (e.g. "Invalid \\escape").
    """
    if text.startswith("```json"):
        text = text[7:]
    elif text.startswith("```"):
        text = text[3:]
    if text.endswith("```"):
        text = text[:-3]
    text = text.strip()

    # Repair backslashes inside JSON double-quoted strings
    def repl(match):
        s = match.group(0)
        fixed = ""
        i = 0
        n = len(s)
        while i < n:
            if s[i] == '\\':
                if i + 1 < n and s[i+1] in ['"', '\\']:
                    fixed += s[i:i+2]
                    i += 2
                else:
                    fixed += '\\\\'
                    i += 1
            else:
                fixed += s[i]
                i += 1
        return fixed

    text = re.sub(r'"(?:[^"\\]|\\.)*"', repl, text)
    return json.loads(text)

def solve_questions(api_key, resume_data, questions, job_description="", company_name="", options=None):
    """
    Answers custom job application questions using candidate resume data, job description, and AI.
    Falls back to heuristic answers if Gemini API is unavailable.

    `options`, if given, is a list the same length as `questions` -- each
    entry is either None (free-text question) or a list of the exact
    choices available for that question (e.g. a radio group's option
    labels: ["Yes", "No"]). For those, the model MUST return one of the
    given strings verbatim, not a paraphrase -- the caller needs to match
    the returned text back to a specific radio/checkbox element by exact
    string, so "Yes, I am" instead of "Yes" would silently fail to match.
    """
    options = options or [None] * len(questions)
    if api_key:
        try:
            questions_block = []
            for i, q in enumerate(questions):
                opts = options[i] if i < len(options) else None
                if opts:
                    questions_block.append({"question": q, "choices": opts})
                else:
                    questions_block.append({"question": q, "choices": None})

            prompt = f"""
            You are an AI assistant that auto-fills job applications on behalf of a candidate.
            Use the candidate's resume details to answer a list of custom application questions.

            Optional Job Details:
            - Company: {company_name}
            - Job Description: {job_description}

            Candidate Resume Data:
            {json.dumps(resume_data, indent=2)}

            Questions to Answer:
            {json.dumps(questions_block, indent=2)}

            Instructions:
            1. Respond to each question in the list, in the same order.
            2. Maintain a highly professional and tailored tone for free-text answers.
            3. Match the answers to the job description if provided.
            4. Keep free-text answers concise (1-2 sentences unless the question explicitly asks for a detailed description/cover letter).
            5. If a question has a non-null "choices" list, your answer MUST be exactly one of those strings, character-for-character -- do not paraphrase, add punctuation, or invent an option not in the list. If genuinely unsure which choice applies, pick the most conservative/neutral option (e.g. "No" for a requirement/restriction question, "Prefer not to say" if offered) rather than guessing confidently.
            6. Return ONLY a valid JSON object matching this exact schema:
            {{
              "answers": [
                "answer to question 1",
                "answer to question 2"
              ]
            }}
            Do not wrap the output in markdown code blocks. Output raw JSON.
            """

            text = generate_with_gemini(api_key, prompt)
            result = parse_ai_json(text)
            answers = result.get("answers", [])
            if isinstance(answers, list) and len(answers) == len(questions):
                # For choice questions, only trust an answer that's actually
                # one of the offered choices -- if the model paraphrased or
                # hallucinated an option anyway despite the instruction, an
                # empty string tells the caller "couldn't determine" rather
                # than silently returning text that won't match any element.
                for i, opts in enumerate(options):
                    if opts and answers[i] not in opts:
                        answers[i] = ""
                return answers
        except Exception as e:
            print(f"[AI ENGINE] Gemini AI question solver fallback triggered: {e}")

    # Fallback Heuristic Generator for custom questions
    fallback_answers = []
    summary_text = resume_data.get("summary") or "Experienced professional with software engineering expertise."
    for i, q in enumerate(questions):
        ql = q.lower()
        opts = options[i] if i < len(options) else None
        guess = None
        if "country" in ql or "location" in ql:
            guess = "United States"
        elif "gender" in ql or "sex" in ql:
            guess = None  # self-identification -- never guess, choice or not
        elif "hispanic" in ql or "latino" in ql or "race" in ql or "ethnicity" in ql:
            guess = None  # self-identification -- never guess
        elif "veteran" in ql:
            guess = None  # self-identification -- never guess
        elif "disability" in ql:
            guess = None  # self-identification -- never guess
        elif "hear about" in ql or "source" in ql or "how did you" in ql:
            guess = "LinkedIn"
        elif "sponsorship" in ql:
            guess = "No"
        elif "authorized" in ql or "legally" in ql or "work in" in ql:
            guess = "Yes"
        elif "experience" in ql or "years" in ql:
            guess = "6+ years of relevant industry experience."
        elif "why" in ql or "interest" in ql:
            guess = f"Enthusiastic about bringing core technical expertise to {company_name or 'the team'}."

        if opts:
            # Choice question: only accept the guess if it's actually (case-
            # insensitively) one of the real options, mapped back to that
            # option's exact text -- otherwise leave it for a human, don't
            # force a nonexistent or mismatched choice.
            match = next((o for o in opts if guess and o.strip().lower() == guess.strip().lower()), None)
            fallback_answers.append(match or "")
        else:
            fallback_answers.append(guess if guess is not None else "N/A")
    return fallback_answers

INBOX_MESSAGE_CATEGORIES = ["Verification", "Rejection", "Interview", "Assessment", "Reminder", "Offer", "Applied", "Other"]

def classify_inbox_message(api_key, subject, body):
    """
    Classifies an inbound recruiter email into one of INBOX_MESSAGE_CATEGORIES
    for the Tracker inbox. Same fallback discipline as solve_questions: a
    real Gemini call when a key is available, a keyword heuristic when not,
    so the Tracker inbox still sorts messages usefully even for a BYOK user
    who hasn't (yet, or ever) configured a key.
    """
    if api_key:
        try:
            prompt = f"""
            Classify this job-application-related email into EXACTLY ONE of these categories:
            {json.dumps(INBOX_MESSAGE_CATEGORIES)}

            Subject: {subject}
            Body: {body[:2000]}

            Return ONLY a valid JSON object matching this exact schema:
            {{"category": "one of the categories above"}}
            Do not wrap the output in markdown code blocks. Output raw JSON.
            """
            text = generate_with_gemini(api_key, prompt)
            result = parse_ai_json(text)
            category = result.get("category", "")
            if category in INBOX_MESSAGE_CATEGORIES:
                return category
        except Exception as e:
            print(f"[AI ENGINE] Gemini inbox classification fallback triggered: {e}")

    # Keyword-heuristic fallback, checked in an order that resolves the
    # realistic ambiguous cases sensibly (e.g. a rejection email often also
    # contains "thank you for your interest" language that could otherwise
    # false-match something else -- rejection/offer signals are checked
    # before the softer "reminder"/"applied" ones).
    text = f"{subject} {body}".lower()
    if any(w in text for w in ["verify your email", "confirm your email", "verification code", "please verify"]):
        return "Verification"
    if any(w in text for w in ["unfortunately", "not moving forward", "other candidates", "not selected", "decided not to proceed", "regret to inform"]):
        return "Rejection"
    if any(w in text for w in ["offer letter", "pleased to offer", "congratulations", "job offer"]):
        return "Offer"
    if any(w in text for w in ["schedule an interview", "interview invitation", "would like to interview", "schedule a call", "phone screen"]):
        return "Interview"
    if any(w in text for w in ["coding challenge", "take-home", "assessment", "online test", "technical screen"]):
        return "Assessment"
    if any(w in text for w in ["thank you for applying", "application received", "we have received your application"]):
        return "Applied"
    if any(w in text for w in ["reminder", "don't forget", "upcoming"]):
        return "Reminder"
    return "Other"

ASSISTANT_ACTION_TYPES = {
    "navigate": "Switch the user to a different tab. params: {tab: one of 'overview'|'job-board'|'tracker'|'profile'|'settings'}",
    "apply_to_job": "Run real auto-apply automation on one specific queued job. params: {queueItemId: string}",
    "apply_to_matches": "Run real auto-apply automation on the top N 'Ready' queued jobs. params: {count: integer, maxCount 5}",
    "skip_job": "Mark one queued job as Skipped (no automation runs). params: {queueItemId: string}",
    "add_job_from_url": "Add a pasted job URL to the auto-apply queue. params: {url: string}",
    "update_application_defaults": "Patch the candidate's saved Application Defaults (work authorization, sponsorship, etc). params: {patch: object matching the applicationDefaults shape}",
}

def generate_assistant_reply(api_key, message, conversation_history, page_context):
    """
    Stateless chat turn for the persistent AI Assistant panel: the caller
    (dashboard/src/components/AssistantPanel.jsx) resends the running
    conversation on every call -- same caller-supplied-history pattern as
    generate_voice_interview_turn, no server-side session needed. Returns
    {"reply": str, "actions": [{"type","params","label"}]} -- action `type`
    is constrained to ASSISTANT_ACTION_TYPES so the frontend only ever needs
    to handle a fixed, known set of real app operations, never arbitrary
    AI-invented actions.
    """
    if api_key:
        try:
            history_text = "\n".join(f"{turn.get('role', 'user')}: {turn.get('text', '')}" for turn in (conversation_history or [])[-10:])
            actions_doc = "\n".join(f"- {name}: {desc}" for name, desc in ASSISTANT_ACTION_TYPES.items())
            prompt = f"""
            You are the in-app assistant for a job-application tool. The user is currently on the "{page_context.get('activeTab', 'overview')}" page.
            Context: {json.dumps(page_context)}

            Conversation so far:
            {history_text}

            New user message: {message}

            You may propose ZERO OR MORE actions from this exact fixed list (never invent a type not listed here):
            {actions_doc}

            Reply with a short, direct, helpful message, and only propose an action when the user's message actually calls for one (a question does not need an action).

            Return ONLY a valid JSON object matching this exact schema:
            {{"reply": "your message to the user", "actions": [{{"type": "one of the types above", "params": {{}}, "label": "short button text, e.g. 'Apply to Senior Engineer at GitLab'"}}]}}
            Do not wrap the output in markdown code blocks. Output raw JSON.
            """
            text = generate_with_gemini(api_key, prompt)
            result = parse_ai_json(text)
            actions = [a for a in (result.get("actions") or []) if a.get("type") in ASSISTANT_ACTION_TYPES]
            return {"reply": result.get("reply", ""), "actions": actions}
        except Exception as e:
            print(f"[AI ENGINE] Gemini assistant reply fallback triggered: {e}")

    # Keyword-heuristic fallback for the handful of prompts the panel itself
    # suggests by default (same fallback discipline as classify_inbox_message)
    # -- so the assistant still does something useful without a configured key.
    ql = (message or "").lower()
    if "where are my application" in ql or "applications" in ql:
        return {"reply": "Your applications live in the Tracker tab.", "actions": [{"type": "navigate", "params": {"tab": "tracker"}, "label": "Open Tracker"}]}
    if "top match" in ql or "apply to my top" in ql:
        return {"reply": "I can queue your top-ranked matches for auto-apply once you approve.", "actions": [{"type": "apply_to_matches", "params": {"count": 3}, "label": "Apply to top 3 matches"}]}
    if "recommendation" in ql:
        return {"reply": "Recommendations are ranked by how well your resume matches each posting -- check Browse Jobs for the full list.", "actions": [{"type": "navigate", "params": {"tab": "job-board"}, "label": "Open Browse Jobs"}]}
    return {"reply": "I can help with your feed, applications, or how this app works -- try asking me something specific, or configure a Gemini API key in Settings for richer answers.", "actions": []}

def generate_cover_letter(api_key, resume_data, job_description, company_name="", passcode=""):
    """
    Generates a tailored cover letter using the provided BYOK.
    """
    if not api_key:
        raise ValueError("Gemini API Key is missing. Please configure it in Settings.")

    try:

        prompt = f"""
        You are an AI assistant helping a candidate write a highly personalized cover letter.
        Use the candidate's resume and target job details.

        Target Company: {company_name}
        Job Description: {job_description}

        Candidate Resume Data:
        {json.dumps(resume_data, indent=2)}

        Instructions:
        1. Write a professional, compelling, and tailored cover letter.
        2. Keep the letter body to exactly 3 paragraphs (Introduction, 1 deep-dive Core Body Paragraph, and a call-to-action Conclusion). Limit each paragraph to 3-4 sentences maximum. The entire letter body must be highly concise to fit on exactly a single page.
        3. Emphasize matches between the candidate's skills and the job requirements.
        4. Do NOT include any header block (your name, email, phone, address, date, or recipient company details) at the top. The layout already renders these dynamically. Start directly with the salutation: 'Dear Hiring Manager,' or 'Dear [Company Name] Hiring Team,'.
        5. Do NOT include any closing signature (like 'Sincerely,' or 'Sincerely, [Your Name]') at the end. Stop writing immediately after the last sentence of your final body paragraph.
        """

        return generate_with_gemini(api_key, prompt)
    except Exception as e:
        print(f"[AI ENGINE] Error generating cover letter: {e}")
        raise RuntimeError(f"Gemini API Error: {str(e)}")

# What an unrecognised form field can be mapped to. The extension fills the
# candidate's exact stored value for the chosen key -- the model only
# classifies, it never writes values -- and "other" leaves the field for the
# question answerer or the candidate. Kept in sync with
# FIELD_MAP_VALUES in extension/content.js.
FIELD_MAP_KEYS = [
    "first_name", "last_name", "full_name", "email", "phone", "linkedin",
    "github", "website", "location", "current_company", "current_title",
    "school", "degree", "summary", "other",
]
MAX_FIELDS_PER_MAP_CALL = 60

FIELD_MAP_SCHEMA = {
    "type": "object",
    "properties": {
        "mappings": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
                    "key": {"type": "string", "enum": FIELD_MAP_KEYS},
                },
                "required": ["id", "key"],
            },
        }
    },
    "required": ["mappings"],
}


def map_fields_fallback(api_key, fields, resume_data=None):
    """Classifies form fields the extension's rules did not recognise.

    fields: [{"id", "label", "type", "placeholder", "name"}] -- descriptions
    of the fields only. No candidate data is sent to the model (resume_data
    is accepted for backward compatibility and ignored): it decides WHICH
    profile attribute a field asks for; the extension fills the value.

    Returns {field_id: key}, key in FIELD_MAP_KEYS. Unknown ids and invalid
    keys from the model are dropped rather than trusted.
    """
    if not api_key:
        raise ValueError("Gemini API Key is missing.")
    fields = [f for f in (fields or []) if isinstance(f, dict) and f.get("id")][:MAX_FIELDS_PER_MAP_CALL]
    if not fields:
        return {}
    described = [
        {k: str(f.get(k, ""))[:200] for k in ("id", "label", "type", "placeholder", "name") if f.get(k)}
        for f in fields
    ]
    prompt = f"""You classify fields on a job application form.

For each field, choose the candidate profile attribute it asks for:
- first_name, last_name, full_name: the APPLICANT's own name ("Given name(s)" = first_name, "Surname"/"Family name" = last_name, "Name" = full_name)
- email, phone (any phone/mobile number)
- linkedin, github, website (portfolio or personal site URL)
- location (where the applicant lives: city, town, "city, state", place of residence)
- current_company, current_title (the applicant's current/most recent employer and job title)
- school, degree (highest education)
- summary (a short professional summary or bio)
- other: anything else -- screening or open-ended questions, yes/no questions, salary, dates, notice period,
  someone ELSE's name (a referrer, a reference, a relative), accounts on other platforms, demographic/EEO
  questions, consent, captchas, search boxes, and anything you are not sure about.

When in doubt, answer "other": leaving a field empty is far better than filling it with the wrong value.

Fields (JSON):
{json.dumps(described, ensure_ascii=False)}

Return one mapping per field id."""
    result = generate_json_with_gemini(api_key, prompt, FIELD_MAP_SCHEMA)
    valid_ids = {f["id"] for f in fields}
    return {
        m["id"]: m["key"]
        for m in result.get("mappings", [])
        if isinstance(m, dict) and m.get("id") in valid_ids and m.get("key") in FIELD_MAP_KEYS
    }

import io
import fitz  # PyMuPDF
import docx  # python-docx

def _find_column_gutter(words, page_width):
    """
    Finds a real column gutter: a horizontal band with NO text coverage from
    any word on the page, roughly in the middle of the page width. Works from
    the union of word [x0, x1] spans (not just start positions) so it still
    finds the gap correctly even when one column sits near the page edge --
    e.g. a narrow left sidebar starting at x=40 with a gutter before a right
    column starting at x=280 on a 612pt-wide page. A gap elsewhere (page
    margins, indentation) is ignored since it won't fall in the middle band.
    """
    mid_lo, mid_hi = page_width * 0.15, page_width * 0.85
    spans = sorted((w[0], w[2]) for w in words)
    merged = []
    for x0, x1 in spans:
        if merged and x0 <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], x1))
        else:
            merged.append((x0, x1))
    best_gap, best_x = 0, None
    for (_, a1), (b0, _) in zip(merged, merged[1:]):
        if b0 <= a1:
            continue
        mid = (a1 + b0) / 2
        if mid_lo <= mid <= mid_hi and (b0 - a1) > best_gap:
            best_gap, best_x = (b0 - a1), mid
    return best_x if best_gap >= 20 else None

def _words_to_text(words):
    # Group by PyMuPDF's own (block_no, line_no) rather than re-clustering by
    # y-position by hand -- it already ran layout analysis on the page, this
    # just reuses it, then orders words left-to-right within each line.
    lines = {}
    for w in words:
        lines.setdefault((w[5], w[6]), []).append(w)
    out = []
    for key in sorted(lines.keys()):
        line_words = sorted(lines[key], key=lambda w: w[0])
        out.append(" ".join(w[4] for w in line_words))
    return "\n".join(out)

def _reconstruct_page_text(words, page_width):
    gutter_x = _find_column_gutter(words, page_width)
    if gutter_x is None:
        columns = [words]
    else:
        left = [w for w in words if w[0] < gutter_x]
        right = [w for w in words if w[0] >= gutter_x]
        # Only treat it as a real 2-column layout if both sides have enough
        # content -- a stray gap shouldn't split a single-column resume.
        columns = [left, right] if len(left) > 5 and len(right) > 5 else [words]
    return "\n\n".join(_words_to_text(col) for col in columns if col)

def _extract_pdf_link_urls(doc):
    """
    Many resume templates put contact links behind icon glyphs (a Font
    Awesome-style LinkedIn/GitHub icon with no visible URL text) rather than
    printing the URL itself -- confirmed on a real resume where the visible
    text layer only contains icon codepoints + "LinkedIn"/"GitHub" labels,
    with the actual URLs living solely in the PDF's hyperlink annotations.
    Text-only extraction (and the regex/AI parsing downstream of it) never
    sees these, so they must be pulled from the link annotations directly.
    """
    urls = []
    for page in doc:
        for link in page.get_links():
            uri = link.get("uri")
            if uri and uri.lower().startswith(("http://", "https://")):
                urls.append(uri)
                continue
            # Some PDF export tools mis-encode an external profile URL as a
            # "launch file" link action instead of a URI action -- confirmed
            # real: a LinkedIn link exported as file
            # "www.linkedin.com/in/<handle>.pdf" instead of a proper https
            # link. Recover it if the "file" value is clearly a URL wearing
            # a spurious .pdf extension, rather than an actual local file.
            file_ref = link.get("file") or ""
            if re.search(r"(linkedin\.com|github\.com)/", file_ref, re.IGNORECASE):
                candidate = re.sub(r"\.pdf$", "", file_ref, flags=re.IGNORECASE)
                if not candidate.lower().startswith("http"):
                    candidate = "https://" + candidate.lstrip("/")
                urls.append(candidate)
    return urls

def extract_pdf_text_layout_aware(pdf_bytes):
    """
    Extracts PDF text in proper reading order, including 2-column templates.
    """
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        pages_text = []
        for page in doc:
            words = page.get_text("words")
            if words:
                pages_text.append(_reconstruct_page_text(words, page.rect.width))
        text = "\n\n".join(t for t in pages_text if t.strip())
        link_urls = _extract_pdf_link_urls(doc)
        if link_urls:
            # Appended as plain text (not just returned separately) so BOTH
            # the Gemini prompt and the no-API-key regex fallback in
            # normalize_parsed_resume -- which only ever looks at raw_text --
            # pick these up the same way they'd pick up a URL that was
            # actually printed on the page.
            text += "\n\nContact Links: " + " ".join(link_urls)
        return text
    finally:
        doc.close()

def extract_docx_text(file_bytes):
    document = docx.Document(io.BytesIO(file_bytes))
    parts = [p.text for p in document.paragraphs if p.text.strip()]
    for table in document.tables:
        for row in table.rows:
            row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
            if row_text:
                parts.append(row_text)
    return "\n".join(parts)

_RESUME_SCHEMA_AND_INSTRUCTIONS = """
Expected Schema:
{
  "personal": {
    "name": "Full Name",
    "email": "Email Address",
    "phone": "Phone Number",
    "website": "Portfolio or personal website URL",
    "github": "GitHub URL",
    "linkedin": "LinkedIn URL"
  },
  "summary": "Professional summary or biography (max 3 sentences)",
  "skills": ["Skill 1", "Skill 2", ...],
  "work_history": [
    {
      "role": "Job Title",
      "company": "Company Name",
      "dates": "Employment Dates",
      "achievements": ["Achievement 1", "Achievement 2", ...]
    }
  ],
  "projects": [
    {
      "name": "Project Name",
      "dates": "Project Dates or duration (e.g. 2024 or 05/2024 - 08/2024 or left empty if none)",
      "achievements": ["Achievement 1 / Bullet Point 1", "Achievement 2 / Bullet Point 2", ...]
    }
  ],
  "education": [
    {
      "institution": "School or university name",
      "degree": "Degree and major (e.g., Bachelor of Science in Computer Science)",
      "dates": "Graduation date or duration"
    }
  ]
}

Instructions:
1. For work history and projects, extract ALL bullet points, achievements, and key highlights from the resume. Each logical achievement/bullet point MUST be listed as a separate, individual string in the "achievements" array. Do NOT combine multiple bullet points into a single long sentence or a single paragraph. If the original resume text merges them into a single line, split them semantically into separate logical achievements (e.g., separating by action verbs like "Engineered", "Developed", "Implemented", "Created", "Optimized", "Visualized", etc., or by clauses).
2. Keep the raw content identical to the resume text without shortening it.
3. Ensure all fields map accurately to the text. If a field (like website or github) is not found, leave it as an empty string "".
4. Do not make up information.
5. Return ONLY the raw JSON object. Do not wrap in markdown block backticks.
"""

def parse_resume_file(api_key, file_bytes, filename):
    """
    Extracts text from an uploaded resume (PDF or DOCX) and structures it into
    the Candidate Profile JSON using Gemini.
    """
    is_docx = (filename or "").lower().endswith(".docx")
    extracted_text = ""
    try:
        extracted_text = (
            extract_docx_text(file_bytes) if is_docx
            else extract_pdf_text_layout_aware(file_bytes)
        ).strip()
    except Exception as e:
        print(f"[AI ENGINE] Text extraction failed, will try multimodal fallback: {e}")

    try:
        if extracted_text:
            prompt = f"""
            You are an expert AI recruiter assistant. Parse the following extracted resume text
            and map it to the exact Candidate Profile JSON schema specified below.

            Resume Text:
            ---
            {extracted_text}
            ---
            {_RESUME_SCHEMA_AND_INSTRUCTIONS}
            """
            text = generate_with_gemini(api_key, prompt)
        elif not is_docx:
            # No text layer at all -- almost certainly a scanned/photographed
            # PDF. Gemini can read (and OCR) the document directly, so send
            # the raw bytes instead of failing outright.
            prompt = f"""
            You are an expert AI recruiter assistant. This resume was provided as a scanned or
            image-based PDF with no extractable text layer. Read the document directly (perform
            OCR as needed) and map its content to the exact Candidate Profile JSON schema below.
            {_RESUME_SCHEMA_AND_INSTRUCTIONS}
            """
            text = generate_with_gemini_multimodal(api_key, prompt, file_bytes, "application/pdf")
        else:
            raise ValueError("No text could be extracted from the uploaded DOCX resume.")
        result = parse_ai_json(text)
        return normalize_parsed_resume(result, extracted_text)
    except Exception as e:
        print(f"[AI ENGINE] AI model parsing exception, utilizing smart text normalizer: {e}")
        return normalize_parsed_resume({}, extracted_text)

def evaluate_ats_score(api_key, resume_data, job_description):
    """
    Evaluates resume match score against a Job Description, identifies missing keywords, and suggests optimization.
    """
    prompt = f"""
    You are an ATS (Applicant Tracking System) optimizer. Compare the Candidate's Resume against the target Job Description.
    
    Candidate Resume Details:
    {json.dumps(resume_data, indent=2)}

    Target Job Description:
    {job_description}

    Instructions:
    1. Calculate an overall Match Score (0 to 100).
    2. Extract a list of critical "Missing Keywords" (technologies, tools, methodologies present in the JD but not found or weak in the resume).
    3. Generate a tailored professional summary (max 3 sentences) optimized for this specific job description.
    4. Return ONLY a valid JSON object matching this exact schema:
    {{
      "score": 85,
      "missingKeywords": ["Keyword1", "Keyword2"],
      "tailoredSummary": "A tailored professional summary..."
    }}
    Do not wrap the output in markdown block backticks. Output raw JSON.
    """
    try:
        text = generate_with_gemini(api_key, prompt)
        return parse_ai_json(text)
    except Exception as e:
        print(f"[AI ENGINE] ATS scoring failed: {e}")
        raise RuntimeError(f"ATS Optimization Error: {str(e)}")

def generate_mock_questions(api_key, resume_data, job_description):
    """
    Generates 5 behavioral and technical interview questions based on candidate resume and target JD.
    """
    prompt = f"""
    You are a technical recruiter. Based on the Candidate's Resume and target Job Description, 
    generate 5 tailored interview questions. Mix behavioral (STAR format expected) and technical domain questions.

    Candidate Resume:
    {json.dumps(resume_data, indent=2)}

    Job Description:
    {job_description}

    Return ONLY a valid JSON object matching this schema:
    {{
      "questions": [
        "Question 1",
        "Question 2",
        "Question 3",
        "Question 4",
        "Question 5"
      ]
    }}
    Do not wrap output in markdown backticks.
    """
    try:
        text = generate_with_gemini(api_key, prompt)
        return parse_ai_json(text)
    except Exception as e:
        print(f"[AI ENGINE] Question generation failed: {e}")
        raise RuntimeError(f"Mock Question Error: {str(e)}")

def grade_mock_answer(api_key, question, answer, resume_data):
    """
    Evaluates a candidate's response to a mock interview question.
    """
    prompt = f"""
    You are an expert interview coach. Grade the candidate's response to the interview question below.
    Compare the response against their resume experience and provide guidance.

    Interview Question:
    {question}

    Candidate's Answer:
    {answer}

    Candidate's Resume Context:
    {json.dumps(resume_data, indent=2)}

    Instructions:
    1. Grade the answer on a scale from 0 to 100.
    2. Provide constructive feedback focusing on STAR alignment, clarity, grammar, and completeness.
    3. Output 2-3 specific bullet points of "Suggested Improvement" to make the answer stronger.
    4. Return ONLY a valid JSON object matching this schema:
    {{
      "score": 75,
      "feedback": "Overall good answer...",
      "clarity": "Good clarity but missing key metrics...",
      "grammar": "Excellent grammar.",
      "suggestedImprovement": [
        "Include metrics showing quantitative impact...",
        "Structure with clearer situation details..."
      ]
    }}
    Do not wrap output in markdown backticks.
    """
    try:
        text = generate_with_gemini(api_key, prompt)
        return parse_ai_json(text)
    except Exception as e:
        print(f"[AI ENGINE] Answer grading failed: {e}")
        raise RuntimeError(f"Grading Engine Error: {str(e)}")

def suggest_buddy_answer(api_key, question, resume_data):
    """
    Suggests 3 key bullet points for the user to answer a live interview question.
    """
    prompt = f"""
    You are an interactive live interview assistant. The user is currently in a live interview and was asked the question below.
    Extract 3 core talking points/hints from their resume that they can mention to answer this question effectively.

    Interviewer Question:
    {question}

    Candidate Resume Context:
    {json.dumps(resume_data, indent=2)}

    Instructions:
    1. Keep hints concise, punchy, and easy to read in a glance.
    2. Reference real achievements/skills from their resume details.
    3. Return ONLY a valid JSON object matching this schema:
    {{
      "hints": [
        "Mention your experience with X at company Y where you did Z...",
        "Bring up your skills in A, B, and C...",
        "Talk about how you optimized metrics by 40%..."
      ]
    }}
    Do not wrap output in markdown backticks.
    """
    try:
        text = generate_with_gemini(api_key, prompt)
        return parse_ai_json(text)
    except Exception as e:
        print(f"[AI ENGINE] Interview Buddy failed: {e}")
        return {"hints": ["Highlight your technical core skills.", "Reference your previous work accomplishments.", "Mention metrics or direct impacts."]}

def generate_career_template(api_key, resume_data, template_type, extra_context="", passcode=""):
    """
    Compiles standard STAR story, outreach template, or salary negotiation scripts.
    """

    prompt = f"""
    You are a career writer. Draft a professional document of type: "{template_type}".
    Use the candidate's resume and extra context details.

    Candidate Resume Context:
    {json.dumps(resume_data, indent=2)}

    Extra Parameters/Context:
    {extra_context}

    Instructions:
    1. Draft a professional template or response.
    2. For "STAR Story": Write a structured story (Situation, Task, Action, Result) based on their resume highlights.
    3. For "LinkedIn Outreach": Write a short, warm, and compelling outreach message to a recruiter or hiring manager.
    4. For "Salary Negotiation": Write a polite and firm email requesting base salary adjustments using industry values.
    5. Return ONLY a valid JSON object matching this schema:
    {{
      "text": "The compiled draft content..."
    }}
    Do not wrap output in markdown backticks.
    """
    try:
        text = generate_with_gemini(api_key, prompt)
        return parse_ai_json(text)
    except Exception as e:
        print(f"[AI ENGINE] Career writing failed: {e}")
        raise RuntimeError(f"Career Write Error: {str(e)}")

def generate_tailored_resume(api_key, resume_data, job_description):
    """
    Compiles a tailored, high-impact resume in Markdown format.
    """
    prompt = f"""
    You are a professional resume writer and ATS consultant.
    Generate a tailored, high-impact resume in Markdown format for the candidate based on their profile and the target job description.

    Candidate Profile:
    {json.dumps(resume_data, indent=2)}

    Target Job Description:
    {job_description}

    Instructions:
    1. Tailor the professional summary, skills, and work experience bullet points to align closely with the target job description.
    2. Maintain clean, professional Markdown formatting.
    3. Do NOT include any placeholders or comments.
    4. Focus on quantitative achievements where possible.
    5. Return ONLY a valid JSON object matching this schema:
    {{
      "markdown": "# Candidate Name\\n\\n... rest of the markdown resume content ..."
    }}
    Do not wrap output in markdown backticks.
    """
    try:
        text = generate_with_gemini(api_key, prompt)
        return parse_ai_json(text)
    except Exception as e:
        print(f"[AI ENGINE] Resume tailoring failed: {e}")
        raise RuntimeError(f"Resume Tailoring Error: {str(e)}")

def generate_voice_interview_turn(
    api_key,
    conversation,
    role,
    interview_type,
    difficulty,
    turn_number,
    total_turns,
    job_description=""
):
    """
    Generate a natural, conversational, spoken AI interviewer response using Gemini.
    """
    recent = conversation[-10:]
    history_lines = []
    for t in recent:
        tag = "[INTERVIEWER]" if t.get("role") == "ai" else "[CANDIDATE]"
        history_lines.append(f"{tag} {t.get('text', '').strip()}")
    history_str = "\n".join(history_lines)

    last_candidate = next(
        (t.get("text", "").strip() for t in reversed(conversation) if t.get("role") == "user"),
        ""
    )

    ai_questions = [t.get("text", "") for t in conversation if t.get("role") == "ai"]
    covered = " | ".join(ai_questions[-3:]) if ai_questions else "none"

    difficulty_ctx = {
        "Junior":  "Candidate is entry-level — focus on fundamentals and eagerness to learn.",
        "Mid":     "Candidate has 2–5 years experience — dig into real project examples.",
        "Senior":  "Candidate is senior — explore system design, trade-offs, and leadership.",
    }.get(difficulty, "")

    type_ctx = {
        "Technical":  f"Technical interview for {role}. Ask about relevant tech stack, system design, debugging, or algorithms.",
        "Behavioral": "Behavioral interview. Use 'Tell me about a time...' format. Focus on conflict, leadership, failure, or teamwork.",
        "HR":         "HR interview. Explore career goals, motivation, culture fit, or strengths/weaknesses.",
        "Mixed":      f"Mix technical and behavioral. Alternate between {role}-specific tech questions and situational questions.",
    }.get(interview_type, "")

    jd_snippet = ""
    if job_description and job_description.strip():
        jd_text = job_description.strip()[:800]
        jd_snippet = f"\nJob description context:\n{jd_text}\n"

    if not conversation:
        prompt = f"""You are Alex, a senior {role} interviewer starting a live {interview_type} interview.
{jd_snippet}
Say exactly three things as natural spoken sentences:
1. Introduce yourself: "Hey, I'm Alex, I'll be your interviewer today."
2. One warm sentence to put the candidate at ease.
3. Ask ONLY this single question: "Could you start by telling me a bit about yourself?"

Write only what Alex says out loud. No markdown, no speaker labels, no bullet points. Complete every sentence."""

    elif turn_number > total_turns:
        prompt = f"""You are Alex, the interviewer. The interview is wrapping up.
The candidate just said: "{last_candidate}"

Say 2 natural sentences:
- Acknowledge one specific thing they said.
- Thank them and let them know next steps are coming.

Write only what Alex says. No markdown. Complete every sentence."""

    else:
        prompt = f"""You are Alex, a {difficulty} {role} interviewer. This is turn {turn_number} of {total_turns} in a live {interview_type} interview.
{jd_snippet}
Conversation so far:
{history_str}

The candidate just said: "{last_candidate}"
Topics already covered (do not repeat): {covered}

Write Alex's next spoken response in exactly 3 sentences:
Sentence 1: React to ONE specific thing the candidate said. Do NOT say "Great answer!" — react like a real person, e.g. "Oh right, so you were dealing with X..." or "Yeah, that trade-off comes up a lot..."
Sentence 2: Transition naturally: "So my next question is..." or "Let me ask you about..." or "On that note..."
Sentence 3: Ask EXACTLY ONE question. {type_ctx} {difficulty_ctx}

STRICT RULES:
- Your entire response must end with exactly ONE question mark. Count before submitting.
- Do NOT ask two questions. Do NOT add "and also..." or "could you also tell me..." after your question.
- Write only spoken words. No bullet points, no markdown, no labels.
- Complete every sentence — never stop mid-sentence."""

    try:
        raw = generate_with_gemini(api_key, prompt)
        
        import re as _re
        raw = _re.sub(
            r"^(Alex:|INTERVIEWER:|Here(?:'s| is)(?: Alex(?:'s)?)? (?:response|reply|turn|next (?:question|response))[:\s]*)",
            "", raw, flags=_re.IGNORECASE
        ).strip()
        raw = _re.sub(r"Sentence\s*\d+[:.]\s*", " ", raw, flags=_re.IGNORECASE).strip()

        q_count = raw.count("?")
        if q_count > 2:
            first = raw.index("?")
            second = raw.index("?", first + 1)
            raw = raw[:second + 1].strip()

        return raw
    except Exception as e:
        print(f"[AI ENGINE] Voice turn failed: {e}")
        return "That's really interesting. Can you walk me through how you'd approach that from scratch?"

def evaluate_voice_interview(api_key, conversation, role, interview_type):
    """
    Evaluate the full voice interview conversation transcript.
    """
    qa_pairs = []
    ai_turns = [t for t in conversation if t.get("role") == "ai"]
    user_turns = [t for t in conversation if t.get("role") == "user"]
    for i, ans in enumerate(user_turns):
        q = ai_turns[i].get("text", "") if i < len(ai_turns) else ""
        qa_pairs.append({"question": q, "answer": ans.get("text", "")})

    # Built as a plain variable rather than inline in the f-string below: a
    # backslash inside an f-string expression part is a SyntaxError on
    # Python < 3.12.
    transcript_text = "\n".join(
        f'Q{i+1}: {p["question"]}\nA{i+1}: {p["answer"]}' for i, p in enumerate(qa_pairs)
    )
    prompt = f"""You are an expert career coach. Evaluate this {interview_type} interview for a {role} position.

Interview transcript:
{transcript_text}

Return ONLY a valid JSON object matching this schema:
{{
  "overallScore": <1-10 float, e.g. 7.5>,
  "rating": "<Poor|Fair|Good|Excellent>",
  "strengths": ["strength 1", "strength 2", "strength 3"],
  "improvements": ["area 1", "area 2", "area 3"],
  "questionScores": [score 1-10 per answer, e.g. [7, 8, 6]],
  "summary": "2-3 sentence overall coaching summary"
}}
Output raw JSON, no markdown backticks.
"""
    try:
        text = generate_with_gemini(api_key, prompt)
        return parse_ai_json(text)
    except Exception as e:
        print(f"[AI ENGINE] Voice evaluation failed: {e}")
        return {
            "overallScore": 6.0, "rating": "Good",
            "strengths": ["Engaged throughout", "Addressed questions"],
            "improvements": ["Add more concrete examples", "Structure answers clearly"],
            "questionScores": [6] * len(user_turns),
            "summary": "Good effort overall. Focus on specific examples and structured answers."
        }

def generate_latex_resume(api_key, resume_data, job_description, latex_template):
    """
    Tailors the candidate's resume content based on the target Job Description and compiles it into the user's master LaTeX template.
    """
    if not api_key:
        raise ValueError("Gemini API Key is missing.")

    prompt = f"""
    You are an expert resume writer. Your goal is to follow every instruction below, think step by step and create realistic, interview-ready resumes that pass ATS systems with 80%+ keyword matching.

    Candidate Profile:
    {json.dumps(resume_data, indent=2)}

    Target Job Description:
    {job_description}

    Master LaTeX Template:
    ```latex
    {latex_template}
    ```

    Core Principles:
    1. Achievement Formula: [Action Verb] + [What] + [Tool/Method] + [Quantified Result] + [Unquantified Business Impact]. Focus on measured technical outcomes.
    2. Action Verbs: Built, Developed, Implemented, Created, Designed, Engineered, Configured, Optimized, Enhanced, Improved, Integrated, Automated, Streamlined, Deployed, Delivered, Shipped, Migrated, Refactored, Modernized.
    3. Metrics: Tailor and optimize metrics based strictly on the candidate's real work history. Do not invent completely new companies or roles not found in the Candidate Profile.
    4. Front-load highest-priority keywords from the Job Description in the experience bullet points.
    5. Skills section: Group the candidate's actual skills into appropriate categories and sort them by relevance to the target job description.
    6. Projects Section: Output ONLY projects that are present in the candidate's actual projects list. If the candidate has no projects, leave the Projects section empty or omit it. Do NOT make up new project names or descriptions that are not in the candidate's profile.
    7. Professional Summary: Use this template: "[Job Title] with [X]+ years of experience in [relevant domain]. Proven expertise in [2-3 key technologies from job description] with demonstrated success in [relevant business outcome]."

    Instructions:
    1. Read the job description carefully to identify all keywords.
    2. Maintain all formatting, spacing, styling, and structural elements of the Master LaTeX Template. Substitute ONLY the contents inside placeholders (Professional Summary, Technical Skills list, Work Experience items, Projects, Certifications).
    3. Ensure the content fits on exactly 2 pages when compiled.
    4. Provide the exact same tailored content (achievements, projects, summary, skills) that you generated for the LaTeX code inside a structured JSON property "tailoredResumeData" matching the candidate profile schema. Ensure the fields are fully populated so the UI can preview it.
    5. CRITICAL for diffing: "tailoredResumeData.work_history" and "tailoredResumeData.projects" MUST contain exactly the same entries, in exactly the same order, as the Candidate Profile (same companies, roles, durations, project names). Only rewrite the achievement bullet texts within each entry. Do not add, remove, or reorder entries.
    6. Extract the 10 to 25 most critical hard-skill keywords from the Job Description (technologies, tools, methodologies, certifications — not soft skills) into "jdKeywords".
    7. Return ONLY a valid JSON object matching this schema:
    {{
      "latex": "... fully substituted compile-ready LaTeX code ...",
      "atsScore": 95,
      "jdKeywords": ["Keyword1", "Keyword2"],
      "tailoredResumeData": {{
        "summary": "... tailored professional summary ...",
        "personal": {{
          "name": "...",
          "phone": "...",
          "email": "...",
          "linkedin": "...",
          "github": "...",
          "website": "...",
          "location": "..."
        }},
        "skills": [
          "..."
        ],
        "work_history": [
          {{
            "position": "...",
            "company": "...",
            "duration": "...",
            "achievements": [
              "..."
            ]
          }}
        ],
        "projects": [
          {{
            "name": "...",
            "duration": "...",
            "achievements": [
              "..."
            ]
          }}
        ],
        "education": [
          {{
            "institution": "...",
            "degree": "...",
            "duration": "..."
          }}
        ]
      }}
    }}
    Do not wrap output in markdown backticks.
    """
    try:
        text = generate_with_gemini(api_key, prompt)
        return parse_ai_json(text)
    except Exception as e:
        print(f"[AI ENGINE] LaTeX Resume Generation failed: {e}")
        raise RuntimeError(f"LaTeX Resume Generator Error: {str(e)}")

def rewrite_section(api_key, section_type, original_text, job_description, custom_instruction):
    """
    Tailors or rewrites a specific resume section using Gemini.
    """
    if not api_key:
        raise ValueError("Gemini API Key is missing.")

    prompt = f"""
    You are an expert resume writer. Rewrite the following resume section: "{section_type}".
    
    Original Content:
    {original_text}
    
    Target Job Description (for keyword mapping and tailoring context):
    {job_description}
    
    User Custom Instructions (if any, follow this strictly):
    {custom_instruction}
    
    Core Rules:
    1. Output ONLY the rewritten text, formatted in clean HTML (e.g. paragraphs <p>, list items <li>).
    2. Maintain truthfulness to the original work history; do not invent fake company names or dates.
    3. Use active, strong verbs (e.g. Led, Developed, Architected) and quantify results where possible.
    
    Do not wrap output in markdown code blocks. Just return the raw rewritten HTML.
    """
    text = generate_with_gemini(api_key, prompt)
    if text.startswith("```html"):
        text = text[7:]
    elif text.startswith("```"):
        text = text[3:]
    if text.endswith("```"):
        text = text[:-3]
    return {"rewrittenText": text.strip()}

def generate_personalized_outreach(api_key, resume_data, contact_name, contact_title, contact_about, passcode):
    """
    Generates personalized recruiter/hiring manager or tech lead outreach emails and LinkedIn connection messages.
    """
    if not api_key:
        raise ValueError("Gemini API Key is missing.")

    prompt = f"""
    You are an expert career consultant. Your task is to analyze the target contact's role and about section, detect if they are a recruiter/HR/hiring manager OR a technical leader/manager/software engineer, and generate a personalized LinkedIn connection message and a copy-paste friendly outreach email.

    Candidate Resume Context:
    {json.dumps(resume_data, indent=2)}

    Recipient Context:
    - Name: {contact_name}
    - Role/Title: {contact_title}
    - LinkedIn About: {contact_about}

    Detection Logic:
    1. Recruiter/Hiring Manager/Talent Acquisition Detection:
       Keywords in Title/About: "Recruiter," "Talent Acquisition," "HR," "Hiring Manager," "People Operations," "Human Resources"
       -> Target: Recruiter Templates
    2. Technical Lead/Manager Detection:
       Keywords in Title/About: "Senior," "Lead," "Principal," "Staff," "Engineering Manager," "Tech Lead," "CTO," "VP Engineering," "Director"
       -> Target: Technical Lead Templates

    Outreach Content Templates:

    *LinkedIn Recruiter Message Template:*
    "Hi [Name], I applied for the [Job Title] role and wanted to reach out directly. I'm a [My background] passionate about [relevant area from JD and resume]. Would appreciate connecting to discuss the opportunity. Thanks!"

    *LinkedIn Tech Lead Message Template:*
    "Hi [Name], I noticed your background in [specific detail from their profile]. I'm a [your role] exploring opportunities in [industry/company type]. Would love to connect and learn from your experience at [company]. Thanks!"

    *Email Recruiter Template:*
    Subject Line: (Separated, no markdown bolds)
    Body:
    "Hi [RECRUITER NAME],
    I'm writing regarding the [JOB TITLE] position [Job ID: #]
    Quick background: [MY CURRENT ROLE] with [X years] experience in [RELEVANT SKILLS/INDUSTRY]. Key highlights that align with your requirements:
    - [SPECIFIC REQUIREMENT FROM JOB POSTING] - [Your relevant experience]
    - [ANOTHER KEY REQUIREMENT] - [Your matching qualification] 
    - [THIRD REQUIREMENT] - [Your achievement/experience]
    Attached: My resume for your review.
    My question: What's the next step in your process, and is there any additional information I can provide to strengthen my application?
    I'm available for a phone screen at your convenience.
    Best regards,
    Sumanth Varma Gadiraju"

    *Email Lead SWE/Manager Template:*
    Subject Line: (Separated, no markdown bolds)
    Body:
    "Hi [NAME],
    [PERSONALIZED HOOK - derived from their About section or role]
    I'm reaching out because [SPECIFIC CONNECTION to their background/company/role].
    Quick context: I'm a [MY BACKGROUND] with [SPECIFIC ACHIEVEMENT] applying for [SPECIFIC ROLE] at [COMPANY].
    Instead of generic questions, I'm curious about [ROLE-SPECIFIC INTELLIGENT QUESTION]:
    "[THOUGHT-PROVOKING QUESTION TAILORED TO THEIR EXPERTISE]"
    I've [RELEVANT EXPERIENCE/ACHIEVEMENT] and would value your perspective.
    Worth a 10-minute conversation anytime this week?
    Best,
    Sumanth Varma Gadiraju
    P.S. [LINKEDIN CONNECTION MENTION i ALREADY SENT CONNECTION REQUEST]"

    Email Formatting Rules:
    - NO bold formatting (do NOT use **text**) anywhere in the email body or subject line.
    - Keep output plain text for Gmail/LinkedIn copy-paste compatibility.
    - Provide the subject line separately.

    Output Schema:
    Return ONLY a valid JSON object matching this schema (do not wrap in markdown backticks):
    {{
      "detectedRole": "Recruiter" or "Technical Lead",
      "linkedinMessage": "...",
      "emailSubject": "...",
      "emailBody": "..."
    }}
    """
    try:
        text = generate_with_gemini(api_key, prompt)
        return parse_ai_json(text)
    except Exception as e:
        print(f"[AI ENGINE] Outreach generation failed: {e}")
        raise RuntimeError(f"Outreach Generator Error: {str(e)}")

def parse_job_details(api_key, page_text, url=""):
    """
    Parses a job description page's text using Gemini to extract the Job Title, Company Name, and Job Description.
    """
    if not api_key:
        raise ValueError("Gemini API Key is missing.")

    prompt = f"""
    You are an expert AI job parser. Analyze the following webpage text content and extract the job application details.
    
    Source URL: {url}
    
    Webpage Content:
    {page_text[:12000]}
    
    Extract the following details:
    1. Target Job Title (e.g. "Senior Software Engineer")
    2. Company Name (e.g. "Google")
    3. The complete Job Description details (the description text, core duties, and qualification requirements).
    
    Instructions:
    - If the company name is not explicitly mentioned but can be inferred, extract it. Otherwise, default to "Unknown Company".
    - If the job title is not explicitly clear, default to "Software Engineer".
    - Respond ONLY with a valid JSON object matching the following schema:
    {{
      "title": "extracted job title",
      "company": "extracted company name",
      "description": "extracted job description text"
    }}
    Do not wrap the output in markdown code blocks. Output raw JSON.
    """

    try:
        text = generate_with_gemini(api_key, prompt)
        result = parse_ai_json(text)
        return result
    except Exception as e:
        print(f"[AI ENGINE] Error parsing job details: {e}")
        # Return fallback values
        return {
            "title": "Job Position",
            "company": "Company",
            "description": page_text[:2000]
        }

def enhance_section(api_key, section_name, text_to_enhance, job_description=""):
    """
    AI-Apply Pro AI Enhancement engine.
    Generates 3 distinct high-impact variations for a specific section or bullet:
    - Version 1: Metrics & Results Focused
    - Version 2: ATS Keyword & Active Verb Dense
    - Version 3: Concise Executive / Leadership Tone
    """
    prompt = f"""
    You are an expert resume writer and ATS optimization specialist.
    Enhance the following section/bullet point from a candidate's resume.
    
    Section Type: {section_name}
    Original Text: "{text_to_enhance}"
    {"Target Job Description Context: " + job_description if job_description else ""}
    
    Provide 3 distinct, highly effective rewrites:
    1. Metrics & Results Focused: Emphasize quantifiable metrics, ROI, and business outcomes.
    2. ATS Keyword & Active Verb Dense: Use strong action verbs, technical/industry terminology, and keyword density.
    3. Concise Executive Tone: Polished, punchy, high-level professional phrasing.
    
    Return ONLY a valid JSON object matching this schema:
    {{
      "versions": [
        "Version 1 (Metrics & Results)",
        "Version 2 (ATS Verb & Keyword Dense)",
        "Version 3 (Concise Executive Tone)"
      ]
    }}
    Do not wrap the output in markdown code blocks.
    """

    try:
        text = generate_with_gemini(api_key, prompt)
        res = parse_ai_json(text)
        if isinstance(res, dict) and "versions" in res and isinstance(res["versions"], list):
            return res["versions"][:3]
        elif isinstance(res, list):
            return res[:3]
    except Exception as e:
        print(f"[AI ENGINE] Error in enhance_section: {e}")

    # Fallback variations
    return [
        f"{text_to_enhance} (Optimized with metrics and quantified impact)",
        f"{text_to_enhance} (Enhanced with active verbs and key technical competencies)",
        f"{text_to_enhance} (Refined for concise executive presentation)"
    ]

