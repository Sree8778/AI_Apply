"""
Job discovery engine: resolves a company to its public ATS job-board API,
fetches current postings, and diffs against a per-user seen-job cache in
Firestore so repeated polls only surface genuinely NEW postings.

Deliberately built on public ATS job-board APIs (Greenhouse, Lever, Ashby,
SmartRecruiters, Workable, BreezyHR) rather than scraping LinkedIn/Indeed
HTML: these six cover a large share of tech-company job boards, the APIs are
free/ToS-friendly and don't require an account, and this is the same
category of data source real "auto-apply" products rely on for reliability
-- HTML scraping (see scraper.py) is comparatively fragile and is kept as a
separate, on-demand-only search path.

Reliability varies across the six -- confirmed live against real, currently
populated boards for Greenhouse/Lever/Ashby/SmartRecruiters; Workable and
BreezyHR had their endpoint mechanics confirmed live (real 200s, correct
response shape) but no populated example was found during testing, so their
normalizers read several plausible field names defensively rather than
trusting one guessed shape. Every ATS not in this list (Workday, iCIMS,
Paylocity, Dayforce, JazzHR, Rippling, Oracle Recruiting Cloud, Gem,
Jobvite, Zoho Recruit, UltiPro/UKG, Dover, Naukri, BrassRing) either has no
stable public API, requires a per-company API key we wouldn't have, or (for
Naukri) is a job portal rather than an ATS -- not worth a generic fetcher.
"""
import re
import requests

REQUEST_TIMEOUT = 8


def _slugify(name):
    s = (name or "").strip().lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def _try_greenhouse(token):
    url = f"https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true"
    res = requests.get(url, timeout=REQUEST_TIMEOUT)
    if not res.ok:
        return None
    data = res.json()
    jobs = data.get("jobs")
    if jobs is None:
        return None
    return jobs


def _try_lever(token):
    url = f"https://api.lever.co/v0/postings/{token}?mode=json"
    res = requests.get(url, timeout=REQUEST_TIMEOUT)
    if not res.ok:
        return None
    data = res.json()
    if not isinstance(data, list):
        return None
    return data


def _try_ashby(token):
    url = f"https://api.ashbyhq.com/posting-api/job-board/{token}"
    res = requests.get(url, timeout=REQUEST_TIMEOUT)
    if not res.ok:
        return None
    data = res.json()
    jobs = data.get("jobs")
    if jobs is None:
        return None
    return jobs


def _try_smartrecruiters(token):
    # Confirmed live against a real company (Wise) with 400+ postings --
    # {offset, limit, totalFound, content: [...]}. content is present (as
    # [], not missing) even for a slug with zero postings, so `is None`
    # (not falsy-check) is what actually distinguishes "no such board".
    url = f"https://api.smartrecruiters.com/v1/companies/{token}/postings?limit=100"
    res = requests.get(url, timeout=REQUEST_TIMEOUT)
    if not res.ok:
        return None
    data = res.json()
    jobs = data.get("content")
    if jobs is None:
        return None
    return jobs


def _try_workable(token):
    # Confirmed live via real browser network capture against the actual
    # careers page (the old GET /api/v1/widget/accounts/{token} the public
    # docs describe is stale and always returns an empty jobs list now).
    # The page's own React app calls this v3 endpoint instead -- POST, JSON
    # filter body, {total, results}. Couldn't find a company with any open
    # roles during testing to confirm exact field names inside `results`,
    # so _normalize_workable below reads several plausible key names
    # defensively rather than trusting one guessed shape.
    url = f"https://apply.workable.com/api/v3/accounts/{token}/jobs"
    res = requests.post(url, json={"query": "", "department": [], "location": [], "workplace": [], "worktype": []}, timeout=REQUEST_TIMEOUT)
    if not res.ok:
        return None
    data = res.json()
    jobs = data.get("results")
    if jobs is None:
        return None
    return jobs


def _try_breezyhr(token):
    # Confirmed live (real 200 + application/json content-type) against
    # real company subdomains (bitpanda, zenefits, gusto) -- all had zero
    # open roles during testing though, so like Workable above,
    # _normalize_breezyhr reads defensively rather than trusting one
    # guessed field shape for the populated case.
    url = f"https://{token}.breezy.hr/json"
    res = requests.get(url, timeout=REQUEST_TIMEOUT)
    if not res.ok:
        return None
    ct = res.headers.get("content-type", "")
    if "json" not in ct:
        # Unclaimed/parked subdomains serve an HTML placeholder page here
        # instead of a real 404 -- the content-type check is what actually
        # distinguishes a real Breezy board from a squatted name.
        return None
    data = res.json()
    if not isinstance(data, list):
        return None
    return data


# Known public-board URL shapes -- if the user pastes a career-page URL
# instead of a bare company name, extract the board token directly rather
# than guessing via slug (much higher hit rate, no probing needed).
_URL_PATTERNS = [
    ("greenhouse", re.compile(r"(?:boards\.greenhouse\.io|job-boards\.greenhouse\.io)/([a-zA-Z0-9_-]+)")),
    ("lever", re.compile(r"jobs\.lever\.co/([a-zA-Z0-9_-]+)")),
    ("ashby", re.compile(r"jobs\.ashbyhq\.com/([a-zA-Z0-9_-]+)")),
    ("smartrecruiters", re.compile(r"(?:jobs|careers)\.smartrecruiters\.com/([a-zA-Z0-9_-]+)")),
    ("workable", re.compile(r"apply\.workable\.com/([a-zA-Z0-9_-]+)")),
    ("breezyhr", re.compile(r"([a-zA-Z0-9_-]+)\.breezy\.hr")),
]

_FETCHERS = {
    "greenhouse": _try_greenhouse,
    "lever": _try_lever,
    "ashby": _try_ashby,
    "smartrecruiters": _try_smartrecruiters,
    "workable": _try_workable,
    "breezyhr": _try_breezyhr,
}


def resolve_ats_board(company_input):
    """
    Given a company name or a career-page URL, determine which ATS they use
    and confirm a working board token by actually calling the API (not just
    guessing a slug and hoping) -- returns
    {"atsType": ..., "boardToken": ..., "companyName": ...} or None if no
    known ATS board could be found for this input.
    """
    company_input = (company_input or "").strip()
    if not company_input:
        return None

    # 1. If it's a URL matching a known ATS's public board pattern, trust it
    #    directly -- this is a confirmed token, not a guess.
    for ats_type, pattern in _URL_PATTERNS:
        m = pattern.search(company_input)
        if m:
            token = m.group(1)
            jobs = _FETCHERS[ats_type](token)
            if jobs is not None:
                return {"atsType": ats_type, "boardToken": token, "companyName": token, "jobCount": len(jobs)}

    # 2. Otherwise treat it as a plain company name: slugify and probe each
    #    ATS's API directly. A 200 with valid job-list JSON confirms the
    #    board actually exists under that slug (not just that the URL was
    #    parseable).
    slug = _slugify(company_input)
    if not slug:
        return None
    for ats_type, fetcher in _FETCHERS.items():
        jobs = fetcher(slug)
        if jobs is not None:
            return {"atsType": ats_type, "boardToken": slug, "companyName": company_input, "jobCount": len(jobs)}

    return None


def _normalize_greenhouse(raw, company_name, token=None):
    out = []
    for j in raw:
        location = ""
        loc_obj = j.get("location") or {}
        if isinstance(loc_obj, dict):
            location = loc_obj.get("name", "")
        out.append({
            "id": f"greenhouse_{j.get('id')}",
            "title": j.get("title", "Job Position"),
            "company": company_name,
            "location": location or "Not specified",
            "url": j.get("absolute_url", ""),
            "postedAt": j.get("updated_at", ""),
            "department": ", ".join(d.get("name", "") for d in (j.get("departments") or [])),
            "source": "Greenhouse",
        })
    return out


def _normalize_lever(raw, company_name, token=None):
    out = []
    for j in raw:
        cat = j.get("categories") or {}
        out.append({
            "id": f"lever_{j.get('id')}",
            "title": j.get("text", "Job Position"),
            "company": company_name,
            "location": cat.get("location", "Not specified"),
            "url": j.get("hostedUrl", ""),
            "postedAt": str(j.get("createdAt", "")),
            "department": cat.get("team", ""),
            "source": "Lever",
        })
    return out


def _normalize_ashby(raw, company_name, token=None):
    out = []
    for j in raw:
        out.append({
            "id": f"ashby_{j.get('id')}",
            "title": j.get("title", "Job Position"),
            "company": company_name,
            "location": j.get("location", "Not specified"),
            "url": j.get("jobUrl", ""),
            "postedAt": j.get("publishedAt", ""),
            "department": j.get("department", ""),
            "source": "Ashby",
        })
    return out


def _normalize_smartrecruiters(raw, company_name, token=None):
    out = []
    for j in raw:
        loc = j.get("location") or {}
        location = loc.get("fullLocation") or ", ".join(filter(None, [loc.get("city"), loc.get("country")])) or ("Remote" if loc.get("remote") else "")
        company_obj = j.get("company") or {}
        department = (j.get("department") or {}).get("label") or (j.get("function") or {}).get("label", "")
        out.append({
            "id": f"smartrecruiters_{j.get('id')}",
            "title": j.get("name", "Job Position"),
            "company": company_obj.get("name") or company_name,
            "location": location or "Not specified",
            "url": f"https://jobs.smartrecruiters.com/{company_obj.get('identifier') or company_name}/{j.get('id')}",
            "postedAt": j.get("releasedDate", ""),
            "department": department,
            "source": "SmartRecruiters",
        })
    return out


def _normalize_workable(raw, company_name, token=None):
    # Field names read defensively (see _try_workable's note) -- multiple
    # plausible keys tried per field so a naming difference degrades to a
    # sensible default instead of an empty/wrong value.
    out = []
    for j in raw:
        loc = j.get("location") or {}
        location = ", ".join(filter(None, [loc.get("city"), loc.get("region"), loc.get("country")])) or ("Remote" if loc.get("telecommuting") else "")
        shortcode = j.get("shortcode") or j.get("code") or j.get("id") or ""
        out.append({
            "id": f"workable_{shortcode}",
            "title": j.get("title") or j.get("name", "Job Position"),
            "company": company_name,
            "location": location or "Not specified",
            "url": j.get("url") or j.get("application_url") or j.get("shortlink") or f"https://apply.workable.com/{company_name}/j/{shortcode}/",
            "postedAt": j.get("published_on") or j.get("created_at", ""),
            "department": j.get("department", ""),
            "source": "Workable",
        })
    return out


def _normalize_breezyhr(raw, company_name, token=""):
    out = []
    for j in raw:
        loc = j.get("location") or {}
        location = loc.get("name") if isinstance(loc, dict) else (loc if isinstance(loc, str) else "")
        friendly_id = j.get("friendly_id") or j.get("id") or ""
        out.append({
            "id": f"breezyhr_{friendly_id}",
            "title": j.get("name") or j.get("title", "Job Position"),
            "company": company_name,
            "location": location or "Not specified",
            "url": j.get("url") or (f"https://{token}.breezy.hr/p/{friendly_id}" if token and friendly_id else ""),
            "postedAt": j.get("published_date", ""),
            "department": j.get("department", ""),
            "source": "BreezyHR",
        })
    return out


_NORMALIZERS = {
    "greenhouse": _normalize_greenhouse,
    "lever": _normalize_lever,
    "ashby": _normalize_ashby,
    "smartrecruiters": _normalize_smartrecruiters,
    "workable": _normalize_workable,
    "breezyhr": _normalize_breezyhr,
}


def fetch_company_jobs(ats_type, board_token, company_name):
    """Fetches and normalizes current postings for one watched company."""
    fetcher = _FETCHERS.get(ats_type)
    normalizer = _NORMALIZERS.get(ats_type)
    if not fetcher or not normalizer:
        return []
    raw = fetcher(board_token)
    if raw is None:
        return []
    return normalizer(raw, company_name, token=board_token)


# Keyword search across a curated set of companies with confirmed-live
# Greenhouse/Lever/Ashby boards (each token below was verified live, not
# guessed blind -- a wrong guess would just silently return nothing per
# _try_greenhouse/_try_lever/_try_ashby's existing fault-tolerant design,
# but a curated, checked list gives a real result set instead of a mostly-
# empty one). This exists so the "Auto Apply" search tab can return postings
# on ATS platforms this product actually autofills, instead of the old
# LinkedIn/Indeed HTML-scraped results -- those always link to LinkedIn's or
# Indeed's own apply page, neither of which this product's autofill engine
# targets, so a candidate would "find" a job here that autofill then
# couldn't actually fill. Small and manually curated rather than a live
# directory API (none exists for free); expand this list over time rather
# than reaching back for LinkedIn/Indeed scraping.
SEED_COMPANIES = [
    ("Airbnb", "greenhouse", "airbnb"), ("Stripe", "greenhouse", "stripe"),
    ("Pinterest", "greenhouse", "pinterest"), ("Reddit", "greenhouse", "reddit"),
    ("Figma", "greenhouse", "figma"), ("Coinbase", "greenhouse", "coinbase"),
    ("Instacart", "greenhouse", "instacart"), ("Asana", "greenhouse", "asana"),
    ("Twitch", "greenhouse", "twitch"), ("Peloton", "greenhouse", "peloton"),
    ("GitLab", "greenhouse", "gitlab"), ("Cloudflare", "greenhouse", "cloudflare"),
    ("Squarespace", "greenhouse", "squarespace"), ("Robinhood", "greenhouse", "robinhood"),
    ("Discord", "greenhouse", "discord"), ("Dropbox", "greenhouse", "dropbox"),
    ("Lyft", "greenhouse", "lyft"), ("Nextdoor", "greenhouse", "nextdoor"),
    ("Doximity", "greenhouse", "doximity"), ("Flexport", "greenhouse", "flexport"),
    ("Samsara", "greenhouse", "samsara"), ("Webflow", "ashby", "webflow"),
    ("Brex", "greenhouse", "brex"), ("Duolingo", "greenhouse", "duolingo"),
    ("Databricks", "greenhouse", "databricks"), ("Scale AI", "greenhouse", "scaleai"),
    ("Lever", "lever", "lever"), ("Palantir", "lever", "palantir"),
    ("Linear", "ashby", "linear"), ("Ramp", "ashby", "ramp"),
    ("Vercel", "greenhouse", "vercel"), ("Deel", "ashby", "deel"),
    ("OpenAI", "ashby", "openai"), ("Notion", "ashby", "notion"),
    ("Mercury", "greenhouse", "mercury"), ("Runway", "ashby", "runway"),
    ("Hex", "ashby", "hex"), ("Modal", "ashby", "modal"),
    ("Cursor", "ashby", "cursor"),
]


def search_seed_company_jobs(query, max_workers=12):
    """
    Fetches current postings from every SEED_COMPANIES board in parallel and
    returns only the ones whose title matches `query` (case-insensitive,
    matches if ANY query word appears -- a broad recall-first filter, same
    spirit as the old LinkedIn/Indeed keyword search it replaces). Parallel
    fetch keeps total latency close to one request's time instead of the sum
    of ~37 sequential ones.
    """
    from concurrent.futures import ThreadPoolExecutor, as_completed

    words = [w for w in re.split(r"\s+", (query or "").strip().lower()) if w]

    def _fetch_one(entry):
        company_name, ats_type, token = entry
        try:
            return fetch_company_jobs(ats_type, token, company_name)
        except Exception:
            return []

    results = []
    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        futures = [pool.submit(_fetch_one, entry) for entry in SEED_COMPANIES]
        for future in as_completed(futures):
            for job in future.result():
                title_lower = (job.get("title") or "").lower()
                if not words or any(w in title_lower for w in words):
                    results.append(job)
    return results
