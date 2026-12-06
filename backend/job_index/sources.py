"""Connectors: one public job-board feed each, normalised to one shape.

Every connector's `list_postings(http, token)` returns the board's current
postings as dicts with these keys (missing values are None):

    external_id, title, company, location, remote, department,
    employment_type, url, apply_url, posted_at (YYYY-MM-DD),
    description (plain text), salary

It returns None when the board does not exist (a 404 or an empty shell),
and raises http.FetchError when the board could not be read, so the crawler
can tell "this board is gone" from "try again later". A connector whose
list feed has no descriptions also has `fetch_detail(http, token, posting)`,
called only for postings the index has not seen before.

Tokens: greenhouse/lever/ashby/workable/smartrecruiters/recruitee use the
company's board slug; workday uses "<host>/<tenant>/<site>", e.g.
"nvidia.wd5.myworkdayjobs.com/nvidia/NVIDIAExternalCareerSite".
"""
import datetime as dt
import html
import re
from html.parser import HTMLParser

MAX_DESCRIPTION = 20000
WORKDAY_PAGE = 20
WORKDAY_MAX_POSTINGS = 2000  # Workday's own search stops here too


# ---------------------------------------------------------------- helpers

class _TextExtractor(HTMLParser):
    BLOCK = {"p", "div", "br", "li", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "section"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip += 1
        elif tag in self.BLOCK:
            self.parts.append("\n")
        if tag == "li":
            self.parts.append("- ")

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.skip:
            self.skip -= 1
        elif tag in self.BLOCK:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def html_to_text(value):
    if not value:
        return None
    p = _TextExtractor()
    p.feed(value)
    text = "".join(p.parts).replace("\xa0", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n\n", text).strip()
    return text[:MAX_DESCRIPTION] or None


def to_date(value):
    """ISO strings, epoch milliseconds and "YYYY-MM-DD hh:mm:ss UTC" -> YYYY-MM-DD."""
    if value in (None, ""):
        return None
    if isinstance(value, (int, float)) or (isinstance(value, str) and value.isdigit()):
        return dt.datetime.fromtimestamp(int(value) / 1000, dt.timezone.utc).date().isoformat()
    m = re.match(r"(\d{4}-\d{2}-\d{2})", str(value))
    return m.group(1) if m else None


def workday_posted_on(text, today=None):
    """Workday lists say "Posted Today", "Posted 3 Days Ago", "Posted 30+ Days Ago"."""
    today = today or dt.date.today()
    t = (text or "").lower()
    if "today" in t:
        return today.isoformat()
    if "yesterday" in t:
        return (today - dt.timedelta(days=1)).isoformat()
    m = re.search(r"(\d+)\s*days? ago", t)
    if m and "+" not in t:
        return (today - dt.timedelta(days=int(m.group(1)))).isoformat()
    return None  # "30+ Days Ago": too vague to date


REMOTE_RE = re.compile(r"\b(remote|anywhere|work from home|wfh)\b", re.I)


def guess_remote(*texts):
    return True if any(t and REMOTE_RE.search(t) for t in texts) else None


def posting(**kw):
    keys = ("external_id", "title", "company", "location", "remote", "department",
            "employment_type", "url", "apply_url", "posted_at", "description", "salary")
    out = {k: kw.get(k) for k in keys}
    out["external_id"] = str(out["external_id"])
    out["title"] = (out["title"] or "").strip()
    return out


def _money(lo, hi, currency, period):
    if not lo and not hi:
        return None
    rng = f"{lo:,}-{hi:,}" if lo and hi else f"{lo or hi:,}"
    return " ".join(x for x in (currency, rng, f"per {period}" if period else "") if x)


# ---------------------------------------------------------------- connectors

class Greenhouse:
    name = "greenhouse"

    @staticmethod
    def list_postings(http, token):
        data = http.get_json(f"https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true")
        if not data or data.get("jobs") is None:
            return None
        out = []
        for j in data["jobs"]:
            loc = (j.get("location") or {}).get("name")
            out.append(posting(
                external_id=j.get("id"), title=j.get("title"), company=j.get("company_name"),
                location=loc, remote=guess_remote(loc),
                department=", ".join(d.get("name", "") for d in j.get("departments") or []) or None,
                url=j.get("absolute_url"), apply_url=j.get("absolute_url"),
                posted_at=to_date(j.get("first_published") or j.get("updated_at")),
                # content is HTML that is itself HTML-escaped
                description=html_to_text(html.unescape(j.get("content") or "")),
            ))
        return out


class Lever:
    name = "lever"

    @staticmethod
    def list_postings(http, token):
        data = http.get_json(f"https://api.lever.co/v0/postings/{token}?mode=json")
        if not isinstance(data, list):
            return None
        out = []
        for j in data:
            cat = j.get("categories") or {}
            sr = j.get("salaryRange") or {}
            lists = "\n\n".join(
                f"{x.get('text', '')}\n{html_to_text(x.get('content')) or ''}" for x in j.get("lists") or []
            )
            desc = "\n\n".join(x for x in (j.get("descriptionPlain"), lists, j.get("additionalPlain")) if x)
            out.append(posting(
                external_id=j.get("id"), title=j.get("text"), company=None,
                location=cat.get("location"),
                remote=True if j.get("workplaceType") == "remote" else guess_remote(cat.get("location")),
                department=cat.get("team") or cat.get("department"),
                employment_type=cat.get("commitment"),
                url=j.get("hostedUrl"), apply_url=j.get("applyUrl"),
                posted_at=to_date(j.get("createdAt")),
                description=(desc or None) and desc[:MAX_DESCRIPTION],
                salary=_money(sr.get("min"), sr.get("max"), sr.get("currency"), sr.get("interval")),
            ))
        return out


class Ashby:
    name = "ashby"

    @staticmethod
    def list_postings(http, token):
        data = http.get_json(f"https://api.ashbyhq.com/posting-api/job-board/{token}?includeCompensation=true")
        if not data or data.get("jobs") is None:
            return None
        out = []
        for j in data["jobs"]:
            if j.get("isListed") is False:
                continue
            comp = j.get("compensation") or {}
            out.append(posting(
                external_id=j.get("id"), title=j.get("title"), company=None,
                location=j.get("location"),
                remote=True if j.get("isRemote") or j.get("workplaceType") == "Remote" else guess_remote(j.get("location")),
                department=j.get("department") or j.get("team"),
                employment_type=j.get("employmentType"),
                url=j.get("jobUrl"), apply_url=j.get("applyUrl"),
                posted_at=to_date(j.get("publishedAt")),
                description=(j.get("descriptionPlain") or html_to_text(j.get("descriptionHtml")) or "")[:MAX_DESCRIPTION] or None,
                salary=comp.get("compensationTierSummary") or comp.get("scrapeableCompensationSalarySummary"),
            ))
        return out


class SmartRecruiters:
    name = "smartrecruiters"
    PAGE = 100

    @classmethod
    def list_postings(cls, http, token):
        out, offset = [], 0
        while True:
            data = http.get_json(
                f"https://api.smartrecruiters.com/v1/companies/{token}/postings?limit={cls.PAGE}&offset={offset}"
            )
            if not data or data.get("content") is None:
                return None if offset == 0 else out
            for j in data["content"]:
                loc = j.get("location") or {}
                where = loc.get("fullLocation") or ", ".join(x for x in (loc.get("city"), loc.get("country")) if x)
                company = (j.get("company") or {})
                out.append(posting(
                    external_id=j.get("id"), title=j.get("name"), company=company.get("name"),
                    location=where or None,
                    remote=True if loc.get("remote") else guess_remote(where),
                    department=(j.get("department") or {}).get("label") or (j.get("function") or {}).get("label"),
                    employment_type=(j.get("typeOfEmployment") or {}).get("label"),
                    url=f"https://jobs.smartrecruiters.com/{company.get('identifier') or token}/{j.get('id')}",
                    apply_url=None, posted_at=to_date(j.get("releasedDate")),
                ))
            offset += len(data["content"])
            if not data["content"] or offset >= (data.get("totalFound") or 0):
                return out

    @staticmethod
    def fetch_detail(http, token, p):
        d = http.get_json(f"https://api.smartrecruiters.com/v1/companies/{token}/postings/{p['external_id']}")
        if not d:
            return {}
        sections = (d.get("jobAd") or {}).get("sections") or {}
        text = "\n\n".join(
            f"{s.get('title', '')}\n{html_to_text(s.get('text')) or ''}".strip()
            for s in sections.values() if isinstance(s, dict) and s.get("text")
        )
        return {"description": text[:MAX_DESCRIPTION] or None, "apply_url": d.get("applyUrl")}


class Workable:
    name = "workable"

    @staticmethod
    def list_postings(http, token):
        out, body = [], {"query": "", "department": [], "location": [], "workplace": [], "worktype": []}
        url = f"https://apply.workable.com/api/v3/accounts/{token}/jobs"
        for _ in range(50):
            data = http.post_json(url, body)
            if not data or data.get("results") is None:
                return None if not out else out
            for j in data["results"]:
                loc = j.get("location") or {}
                where = ", ".join(x for x in (loc.get("city"), loc.get("region"), loc.get("country")) if x)
                code = j.get("shortcode") or j.get("id")
                out.append(posting(
                    external_id=code, title=j.get("title"), company=None, location=where or None,
                    remote=True if j.get("remote") or j.get("workplace") == "remote" else guess_remote(where),
                    department=", ".join(j.get("department") or []) if isinstance(j.get("department"), list) else j.get("department"),
                    employment_type=j.get("type"),
                    url=f"https://apply.workable.com/{token}/j/{code}/",
                    apply_url=f"https://apply.workable.com/{token}/j/{code}/apply/",
                    posted_at=to_date(j.get("published")),
                ))
            if not data.get("nextPage"):
                return out
            body = {**body, "token": data["nextPage"]}
        return out


class Recruitee:
    name = "recruitee"

    @staticmethod
    def list_postings(http, token):
        data = http.get_json(f"https://{token}.recruitee.com/api/offers/")
        if not data or data.get("offers") is None:
            return None
        out = []
        for j in data["offers"]:
            sal = j.get("salary") or {}
            where = j.get("location") or ", ".join(x for x in (j.get("city"), j.get("country")) if x)
            desc = "\n\n".join(x for x in (html_to_text(j.get("description")), html_to_text(j.get("requirements"))) if x)
            out.append(posting(
                external_id=j.get("id"), title=j.get("title"), company=j.get("company_name"),
                location=where or None,
                remote=True if j.get("remote") else guess_remote(where),
                department=j.get("department"), employment_type=j.get("employment_type_code"),
                url=j.get("careers_url"), apply_url=j.get("careers_apply_url"),
                posted_at=to_date(j.get("published_at")),
                description=desc[:MAX_DESCRIPTION] or None,
                salary=_money(_int(sal.get("min")), _int(sal.get("max")), sal.get("currency"), sal.get("period")),
            ))
        return out


def _int(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


class Workday:
    name = "workday"

    @staticmethod
    def split(token):
        host, tenant, site = token.split("/", 2)
        return host, tenant, site

    @classmethod
    def list_postings(cls, http, token, today=None):
        host, tenant, site = cls.split(token)
        api = f"https://{host}/wday/cxs/{tenant}/{site}"
        out, offset, total = [], 0, None
        while offset < WORKDAY_MAX_POSTINGS:
            data = http.post_json(f"{api}/jobs", {"appliedFacets": {}, "limit": WORKDAY_PAGE, "offset": offset, "searchText": ""})
            if data is None or data.get("jobPostings") is None:
                return None if offset == 0 else out
            if total is None:
                total = data.get("total") or 0  # only the first page carries the real total
            for j in data["jobPostings"]:
                path = j.get("externalPath") or ""
                loc = j.get("locationsText")
                out.append(posting(
                    external_id=path.rsplit("_", 1)[-1] if "_" in path else path,
                    title=j.get("title"), company=None,
                    location=None if re.fullmatch(r"\d+ Locations", loc or "") else loc,
                    remote=guess_remote(loc, j.get("title")),
                    url=f"https://{host}/{site}{path}", apply_url=f"https://{host}/{site}{path}/apply",
                    posted_at=workday_posted_on(j.get("postedOn"), today),
                ) | {"_path": path})  # kept for fetch_detail, not stored
            offset += len(data["jobPostings"])
            if not data["jobPostings"] or offset >= total:
                break
        return out

    @classmethod
    def fetch_detail(cls, http, token, p):
        host, tenant, site = cls.split(token)
        path = p.get("_path") or "/job/" + p["external_id"]
        d = http.get_json(f"https://{host}/wday/cxs/{tenant}/{site}{path}")
        info = (d or {}).get("jobPostingInfo") or {}
        if not info:
            return {}
        locs = [info.get("location")] + list(info.get("additionalLocations") or [])
        where = "; ".join(x for x in locs if x)
        return {
            "description": html_to_text(info.get("jobDescription")),
            "location": where or p.get("location"),
            "remote": guess_remote(where, info.get("remoteType")) or p.get("remote"),
            "employment_type": info.get("timeType"),
            "posted_at": to_date(info.get("startDate")) or p.get("posted_at"),
            # hiringOrganization is the legal entity ("2100 NVIDIA USA"): the
            # board's own company name is the better label, so it is not used.
        }


CONNECTORS = {c.name: c for c in (Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, Workday)}
