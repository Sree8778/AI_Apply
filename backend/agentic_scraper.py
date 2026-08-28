import re
import json
import requests
from bs4 import BeautifulSoup

def transform_linkedin_url(url):
    """
    Transforms any LinkedIn job URL into the unauthenticated LinkedIn Guest Job API endpoint.
    Bypasses LinkedIn's login/auth wall completely!
    """
    if "linkedin.com" in url.lower():
        # Match currentJobId parameter
        match_param = re.search(r'currentJobId=(\d{8,})', url)
        if match_param:
            job_id = match_param.group(1)
            print(f"[Genspark Scraper] Extracted LinkedIn Job ID from URL param: {job_id}")
            return f"https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/{job_id}"

        # Match job ID in view path (e.g. /jobs/view/4378357766 or /jobs/view/role-title-4378357766)
        match_path = re.search(r'jobs/view/(?:[a-zA-Z0-9\-]*?--)?(\d{8,})', url) or re.search(r'view/(\d{8,})', url) or re.search(r'-(\d{8,})(?:\?|$)', url)
        if match_path:
            job_id = match_path.group(1)
            print(f"[Genspark Scraper] Transformed LinkedIn URL to Guest API endpoint for Job ID: {job_id}")
            return f"https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/{job_id}"

    return url

def fetch_page_html(url, timeout=8):
    """
    Fast & Resilient Web Fetcher (HTTP Client + Browser Fallback)
    """
    # Smart URL Transformation (e.g. LinkedIn Auth Wall Bypass)
    target_url = transform_linkedin_url(url)

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9"
    }

    # Step 1: Rapid HTTP fetch
    try:
        resp = requests.get(target_url, headers=headers, timeout=timeout)
        if resp.ok and len(resp.text) > 200:
            print(f"[Genspark Scraper] Rapid HTTP fetch succeeded ({len(resp.text)} bytes)")
            return resp.text
    except Exception as err:
        print(f"[Genspark Scraper] HTTP fetch notice: {err}")

    # Step 2: Headless Playwright Browser fallback
    try:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(user_agent=headers["User-Agent"])
            page = context.new_page()
            page.goto(target_url, timeout=timeout * 1000, wait_until="domcontentloaded")
            html = page.content()
            browser.close()
            if html and len(html) > 200:
                print(f"[Genspark Scraper] Playwright browser fetch succeeded ({len(html)} bytes)")
                return html
    except Exception as e:
        print(f"[Genspark Scraper] Playwright fallback notice: {e}")

    return ""

def clean_html_to_markdown(html):
    """
    HTML Reader Engine: Strips navbars, login walls, ads, scripts, and formats content into clean text/markdown
    """
    if not html:
        return ""

    soup = BeautifulSoup(html, "html.parser")

    # If this is a LinkedIn Guest API card response, target the main description container directly
    linkedin_desc = soup.find('div', class_='show-more-less-html__markup') or soup.find('div', class_='description__text')
    if linkedin_desc:
        title_el = soup.find('h2', class_='top-card-layout__title') or soup.find('h1')
        comp_el = soup.find('a', class_='topcard__org-name-link') or soup.find('span', class_='topcard__flavor')
        
        job_title = title_el.get_text(strip=True) if title_el else ""
        company = comp_el.get_text(strip=True) if comp_el else ""
        desc_text = linkedin_desc.get_text(separator='\n', strip=True)

        header_str = f"### {job_title}\n**Company**: {company}\n\n" if job_title else ""
        return (header_str + desc_text)[:4000]

    # Strip noise tags
    for tag in soup(["script", "style", "nav", "footer", "header", "svg", "iframe", "noscript", "form", "button"]):
        tag.decompose()

    main_content = soup.find("main") or soup.find("article") or soup.find("div", class_=re.compile(r'content|job|posting|detail|description|body', re.I)) or soup.body or soup

    lines = []
    auth_wall_keywords = ["sign in with a passkey", "by clicking continue, you agree to linkedin", "one-time link to your primary email", "agree & join linkedin", "sign in to linkedin"]

    for elem in main_content.find_all(['h1', 'h2', 'h3', 'p', 'li', 'td', 'span', 'div']):
        text = elem.get_text(separator=' ', strip=True)
        if not text or len(text) < 3:
            continue
        
        # Skip auth wall noise
        lower_text = text.lower()
        if any(kw in lower_text for kw in auth_wall_keywords):
            continue

        tag_name = elem.name
        if tag_name in ['h1', 'h2', 'h3']:
            lines.append(f"\n### {text}\n")
        elif tag_name == 'li':
            lines.append(f"- {text}")
        elif len(text.split()) > 3:
            lines.append(text)

    clean_lines = []
    seen = set()
    for line in lines:
        stripped = line.strip()
        if stripped and (stripped not in seen or len(stripped) < 20):
            clean_lines.append(line)
            seen.add(stripped)

    return "\n".join(clean_lines[:150]).strip()

def genspark_scrape_url(url, api_key=None):
    """
    High-level Genspark Agentic Scrape & AI Entity Normalizer
    """
    print(f"[Genspark Scraper] Scraping: {url}")
    raw_html = fetch_page_html(url)
    clean_text = clean_html_to_markdown(raw_html)

    title_match = re.search(r'<title[^>]*>(.*?)</title>', raw_html, re.I | re.S)
    page_title = title_match.group(1).strip() if title_match else ""
    page_title = re.sub(r'\s+', ' ', page_title)

    emails = list(set(re.findall(r'[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}', raw_html + " " + clean_text)))
    phones = list(set(re.findall(r'(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}', raw_html + " " + clean_text)))
    skills_found = []
    known_skills = ["React", "Python", "Node.js", "TypeScript", "JavaScript", "SQL", "PostgreSQL", "AWS", "Docker", "Git", "REST APIs", "GraphQL", "Java", "C++", "Go", "HTML", "CSS", "TailwindCSS", "Flask", "Django", "FastAPI"]
    for s in known_skills:
        if re.search(r'\b' + re.escape(s) + r'\b', clean_text, re.IGNORECASE):
            skills_found.append(s)

    scraped_data = {
        "url": url,
        "title": page_title or "Extracted Job Posting",
        "clean_content": clean_text[:3500],
        "emails": emails[:5],
        "phones": phones[:3],
        "skills": skills_found,
        "raw_text_length": len(clean_text)
    }

    if api_key and len(clean_text) > 50:
        try:
            import ai_engine
            prompt = f"""
            You are a Genspark-style AI Scraper. Analyze the web page text extracted from {url}:
            ---
            {clean_text[:3000]}
            ---

            Extract and return ONLY a valid JSON object matching this schema:
            {{
                "page_type": "Job Posting | Candidate Profile | Company Overview | Article",
                "title": "Main Title or Role",
                "company_or_author": "Company Name or Author Name",
                "location": "Location or Remote status",
                "summary": "Concise 2-3 sentence overview",
                "key_highlights": ["Highlight 1", "Highlight 2"],
                "required_skills": ["Skill 1", "Skill 2"]
            }}
            """
            ai_res = ai_engine.generate_with_gemini(api_key, prompt)
            ai_json = ai_engine.parse_ai_json(ai_res)
            if isinstance(ai_json, dict) and ai_json:
                scraped_data["ai_analysis"] = ai_json
        except Exception as ai_err:
            print(f"[Genspark Scraper] AI enrichment notice: {ai_err}")

    return scraped_data
