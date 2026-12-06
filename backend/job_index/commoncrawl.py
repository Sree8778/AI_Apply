"""Discover company boards from the Common Crawl URL index.

Common Crawl publishes, for every monthly crawl, an index of all URLs it
fetched. Querying it for each ATS host ("jobs.lever.co/*", every
"*.myworkdayjobs.com" page, ...) yields thousands of company board slugs
that no hand-made list would have. Each candidate is then checked against
the board's own public feed before it is added (see __main__ discover).

The index server is often overloaded (504s); requests are retried with
backoff, and one page of results at a time is enough to make progress.
"""
import json


from .detect import boards_in_text

COLLINFO = "https://index.commoncrawl.org/collinfo.json"

# (ats, CDX query) -- a host pattern Common Crawl can look up directly.
QUERIES = {
    "greenhouse": [{"url": "boards.greenhouse.io/*"}, {"url": "job-boards.greenhouse.io/*"}],
    "lever": [{"url": "jobs.lever.co/*"}],
    "ashby": [{"url": "jobs.ashbyhq.com/*"}],
    "smartrecruiters": [{"url": "jobs.smartrecruiters.com/*"}],
    "workable": [{"url": "apply.workable.com/*"}],
    "recruitee": [{"url": "recruitee.com", "matchType": "domain"}],
    "workday": [{"url": "myworkdayjobs.com", "matchType": "domain"}],
}


def latest_collection(http):
    return http.get_json(COLLINFO)[0]["cdx-api"]


def page_count(http, cdx_api, query):
    data = http.get_json(cdx_api, params={**query, "output": "json", "showNumPages": "true"})
    return int((data or {}).get("pages", 0))


def boards_from_cdx(text, ats):
    """(ats, token) pairs in a CDX JSON-lines response, for one ATS."""
    urls = []
    for line in (text or "").splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            urls.append(json.loads(line)["url"])
        except (ValueError, KeyError):
            continue
    found = []
    for b in boards_in_text("\n".join(urls)):
        if b[0] == ats and b not in found:
            found.append(b)
    return found


def discover(http, ats, pages=1, start_page=0, cdx_api=None, log=print):
    """Candidate boards for one ATS from `pages` pages of the newest index."""
    cdx_api = cdx_api or latest_collection(http)
    found = []
    for query in QUERIES[ats]:
        total = page_count(http, cdx_api, query)
        log(f"  {query['url']}: {total} index pages")
        for page in range(start_page, min(start_page + pages, total)):
            res = http.request("GET", cdx_api, params={**query, "output": "json", "fl": "url", "page": page},
                               timeout=120)
            if not res.ok:
                log(f"  page {page}: HTTP {res.status_code}")
                continue
            for b in boards_from_cdx(res.text, ats):
                if b not in found:
                    found.append(b)
    return found

