"""Find job boards: from a URL, or by reading a company's careers page.

`boards_in_text(text)` finds every ATS board referenced anywhere in a piece
of text (a URL, a page's HTML with its links, iframes and embed scripts).
`scan_careers_page(http, url_or_domain)` fetches a company's site, follows
its careers link if it has one, and returns the boards it embeds or links
to, plus any schema.org JobPosting entries (JSON-LD) published on the page,
which is how sites without a known ATS describe their openings.
"""
import json
import re
from urllib.parse import urljoin, urlsplit

from .http import FetchError
from .sources import html_to_text, posting, to_date

SLUG = r"([A-Za-z0-9][A-Za-z0-9_.-]*)"
NOT_SLUGS = {"embed", "api", "v1", "jobs", "job", "js", "static", "assets", "careers", "boards", "favicon.ico"}

PATTERNS = [
    # Greenhouse embeds name the board in a query parameter.
    ("greenhouse", re.compile(r"greenhouse\.io/embed/job_board(?:/js)?\?for=" + SLUG, re.I)),
    ("greenhouse", re.compile(r"boards-api\.greenhouse\.io/v1/boards/" + SLUG, re.I)),
    ("greenhouse", re.compile(r"(?:job-)?boards(?:\.eu)?\.greenhouse\.io/" + SLUG, re.I)),
    ("lever", re.compile(r"(?:jobs|api)\.lever\.co/(?:v0/postings/)?" + SLUG, re.I)),
    ("ashby", re.compile(r"jobs\.ashbyhq\.com/" + SLUG, re.I)),
    ("ashby", re.compile(r"api\.ashbyhq\.com/posting-api/job-board/" + SLUG, re.I)),
    ("smartrecruiters", re.compile(r"(?:jobs|careers)\.smartrecruiters\.com/" + SLUG, re.I)),
    ("smartrecruiters", re.compile(r"api\.smartrecruiters\.com/v1/companies/" + SLUG, re.I)),
    ("workable", re.compile(r"apply\.workable\.com/(?:api/v\d/accounts/)?" + SLUG, re.I)),
    ("recruitee", re.compile(r"//" + SLUG + r"\.recruitee\.com", re.I)),
]
# https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite/job/...
WORKDAY_RE = re.compile(
    r"https?://([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com/(?:wday/cxs/[a-z0-9_-]+/)?(?:[a-z]{2}-[A-Z]{2}/)?([A-Za-z0-9_-]+)"
)
WORKDAY_NOT_SITES = {"wday", "job", "jobs", "login", "en-US"}


def boards_in_text(text):
    """Every (ats, token) referenced in text, in order of first appearance."""
    found = []
    for ats, pat in PATTERNS:
        for m in pat.finditer(text or ""):
            token = m.group(1).rstrip(".").lower()
            if ats != "recruitee" and token in NOT_SLUGS:
                continue
            if ats == "recruitee" and token in ("www", "app", "api", "careers"):
                continue
            found.append((m.start(), ats, token))
    for m in WORKDAY_RE.finditer(text or ""):
        tenant, wd, site = m.group(1), m.group(2), m.group(3)
        if site in WORKDAY_NOT_SITES:
            continue
        found.append((m.start(), "workday", f"{tenant}.{wd}.myworkdayjobs.com/{tenant}/{site}"))
    seen, out = set(), []
    for _, ats, token in sorted(found):
        if (ats, token) not in seen:
            seen.add((ats, token))
            out.append((ats, token))
    return out


def board_from_url(url):
    boards = boards_in_text(url)
    return boards[0] if boards else None


# ---------------------------------------------------------------- JSON-LD

LD_RE = re.compile(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', re.I | re.S)


def _walk_ld(node):
    if isinstance(node, list):
        for x in node:
            yield from _walk_ld(x)
    elif isinstance(node, dict):
        types = node.get("@type")
        types = types if isinstance(types, list) else [types]
        if "JobPosting" in types:
            yield node
        for key in ("@graph", "itemListElement", "item"):
            if key in node:
                yield from _walk_ld(node[key])


def _ld_location(job):
    locs = job.get("jobLocation")
    locs = locs if isinstance(locs, list) else [locs]
    out = []
    for loc in locs:
        addr = (loc or {}).get("address") if isinstance(loc, dict) else None
        if isinstance(addr, dict):
            out.append(", ".join(str(addr[k]) for k in ("addressLocality", "addressRegion", "addressCountry")
                                 if isinstance(addr.get(k), str) and addr.get(k)))
        elif isinstance(addr, str):
            out.append(addr)
    return "; ".join(x for x in out if x) or None


def jobpostings_in_html(page_html, page_url):
    """schema.org JobPosting entries on a page, as normalised postings."""
    out = []
    for block in LD_RE.findall(page_html or ""):
        try:
            data = json.loads(block.strip())
        except ValueError:
            continue
        for job in _walk_ld(data):
            org = job.get("hiringOrganization")
            org = org.get("name") if isinstance(org, dict) else org
            ident = job.get("identifier")
            ident = ident.get("value") if isinstance(ident, dict) else ident
            url = job.get("url") or page_url
            out.append(posting(
                external_id=ident or url, title=html_to_text(job.get("title")) or "",
                company=org if isinstance(org, str) else None,
                location=_ld_location(job),
                remote=True if job.get("jobLocationType") == "TELECOMMUTE" else None,
                employment_type=", ".join(job["employmentType"]) if isinstance(job.get("employmentType"), list) else job.get("employmentType"),
                url=url, apply_url=url, posted_at=to_date(job.get("datePosted")),
                description=html_to_text(job.get("description")),
            ))
    return [p for p in out if p["title"]]


class JsonLdPage:
    """A careers page with no known ATS that publishes JobPosting JSON-LD.
    Its token is the page URL."""
    name = "jsonld"

    @staticmethod
    def list_postings(http, token):
        try:
            page, final_url = http.get_text(token)
        except FetchError as e:
            if e.status in (404, 410):
                return None
            raise
        return jobpostings_in_html(page, final_url)  # [] is a real "no openings right now"


# ---------------------------------------------------------------- careers pages

CAREERS_LINK_RE = re.compile(
    r'<a\b[^>]*href=["\']([^"\'#]+)["\'][^>]*>(.*?)</a>', re.I | re.S
)
CAREERS_WORDS = re.compile(r"\b(careers?|jobs|join (?:us|our team)|work with us|open (?:roles|positions))\b", re.I)


def careers_links(page_html, base_url):
    """Same-site links that look like a careers page, best first."""
    base_host = (urlsplit(base_url).hostname or "").removeprefix("www.")
    scored = []
    for href, label in CAREERS_LINK_RE.findall(page_html or ""):
        text = re.sub(r"<[^>]+>", " ", label)
        url = urljoin(base_url, href.strip())
        host = (urlsplit(url).hostname or "").removeprefix("www.")
        if not (host == base_host or host.endswith("." + base_host)):
            continue
        score = (2 if CAREERS_WORDS.search(text) else 0) + (1 if CAREERS_WORDS.search(urlsplit(url).path) else 0)
        if score:
            scored.append((-score, url))
    seen, out = set(), []
    for _, url in sorted(scored):
        if url not in seen:
            seen.add(url)
            out.append(url)
    return out


def scan_careers_page(http, target, follow=2):
    """Boards and JSON-LD postings for a company domain or careers URL."""
    url = target if re.match(r"https?://", target) else f"https://{target.strip('/')}"
    boards, postings, visited = [], [], []
    queue = [url]
    while queue and len(visited) <= follow:
        current = queue.pop(0)
        if current in visited:
            continue
        visited.append(current)
        try:
            page, final_url = http.get_text(current)
        except FetchError:
            continue
        for b in boards_in_text(final_url + "\n" + page):
            if b not in boards:
                boards.append(b)
        postings += jobpostings_in_html(page, final_url)
        if not boards and not postings:
            queue += [u for u in careers_links(page, final_url) if u not in visited][:2]
    return {"boards": boards, "jsonld_postings": postings, "visited": visited}
