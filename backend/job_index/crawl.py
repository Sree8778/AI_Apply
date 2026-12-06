"""Crawl the boards in the index and keep their postings current.

Network work (listing a board, fetching details) runs in a thread pool;
every database write happens on the calling thread. PoliteHTTP spaces out
requests per host, so boards on different hosts crawl in parallel while
one host never sees more than one request at a time.
"""
from concurrent.futures import ThreadPoolExecutor, as_completed

from . import sources
from .detect import JsonLdPage
from .http import FetchError

CONNECTORS = {**sources.CONNECTORS, JsonLdPage.name: JsonLdPage}
DETAIL_BUDGET = 150  # detail requests per board per crawl (Workday, SmartRecruiters)


def fetch_board(http, ats, token, described=frozenset(), detail_budget=DETAIL_BUDGET):
    """Returns (postings, complete), or None if the board does not exist."""
    conn = CONNECTORS[ats]
    postings = conn.list_postings(http, token)
    if postings is None:
        return None
    complete = not (ats == "workday" and len(postings) >= sources.WORKDAY_MAX_POSTINGS)
    detail = getattr(conn, "fetch_detail", None)
    if detail:
        budget = detail_budget
        for p in postings:
            if p.get("description") or p["external_id"] in described:
                continue  # already described in the index: COALESCE keeps it
            if budget <= 0:
                break
            budget -= 1
            try:
                extra = detail(http, token, p) or {}
            except FetchError:
                continue  # the listing is still good; try the detail next crawl
            p.update({k: v for k, v in extra.items() if v not in (None, "")})
    for p in postings:
        p.pop("_path", None)
    return postings, complete


def crawl(store, http, stale_hours=6, max_boards=None, workers=8, ats=None, log=print):
    due = store.boards_due(stale_hours=stale_hours, limit=max_boards, ats=ats)
    totals = {"boards": len(due), "ok": 0, "failed": 0, "gone": 0, "new": 0, "closed": 0}
    if not due:
        log("nothing to crawl: every board was crawled recently")
        return totals
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {
            pool.submit(fetch_board, http, b["ats"], b["token"], frozenset(store.described_ids(b["id"]))): b
            for b in due
        }
        for fut in as_completed(futures):
            b = futures[fut]
            label = f"{b['ats']}:{b['token']}"
            try:
                result = fut.result()
            except Exception as e:  # FetchError, or a feed whose shape changed
                status = store.board_failed(b["id"], e)
                totals["failed"] += 1
                log(f"  ! {label}: {e} ({status})")
                continue
            if result is None:
                status = store.board_failed(b["id"], "board not found", not_found=True)
                totals["gone" if status == "gone" else "failed"] += 1
                log(f"  ! {label}: not found ({status})")
                continue
            postings, complete = result
            s = store.save_board_postings(b["id"], postings, company=b["company"], complete=complete)
            totals["ok"] += 1
            totals["new"] += s["new"]
            totals["closed"] += s["closed"]
            log(f"  {label}: {len(postings)} open, {s['new']} new, {s['closed']} closed"
                + ("" if complete else " (partial: board too large to read whole)"))
    return totals


def verify_board(http, ats, token):
    """Does this board exist and list postings? Returns the posting count or None."""
    try:
        if ats == "workday":  # one page is proof enough; a full read is ~100 requests
            host, tenant, site = sources.Workday.split(token)
            data = http.post_json(f"https://{host}/wday/cxs/{tenant}/{site}/jobs",
                                  {"appliedFacets": {}, "limit": 1, "offset": 0, "searchText": ""})
            return None if not data or data.get("jobPostings") is None else data.get("total", 0)
        postings = CONNECTORS[ats].list_postings(http, token)
    except (FetchError, ValueError):
        return None
    return None if postings is None else len(postings)
