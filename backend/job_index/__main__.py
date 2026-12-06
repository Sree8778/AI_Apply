"""Command line for the job index. Run from backend/:

    python -m job_index seed                      # add the curated starter boards
    python -m job_index add <url-or-domain> ...   # a board URL, careers page or company site
    python -m job_index discover commoncrawl --ats lever --pages 1
    python -m job_index crawl [--max-boards 50] [--stale-hours 6]
    python -m job_index search "backend engineer" [--location Berlin] [--remote]
    python -m job_index stats

The index lives in backend/data/job_index.sqlite3 (override with JOB_INDEX_DB).
Every board is checked against its own public feed before it is added, so
the index never fills up with guessed slugs that do not exist.
"""
import argparse
import json
import sys

from . import commoncrawl
from .crawl import crawl, verify_board
from .detect import board_from_url, scan_careers_page
from .http import FetchError, PoliteHTTP
from .store import DEFAULT_DB, Store

# Curated starting set. The six-ATS list in job_discovery.py (each slug
# checked live when it was written) plus Workday tenants of large employers.
WORKDAY_SEEDS = [
    ("NVIDIA", "nvidia.wd5.myworkdayjobs.com/nvidia/NVIDIAExternalCareerSite"),
    ("Salesforce", "salesforce.wd12.myworkdayjobs.com/salesforce/External_Career_Site"),
    ("Adobe", "adobe.wd5.myworkdayjobs.com/adobe/external_experienced"),
    ("Intel", "intel.wd1.myworkdayjobs.com/intel/External"),
    ("Mastercard", "mastercard.wd1.myworkdayjobs.com/mastercard/CorporateCareers"),
]


def seed_boards():
    sys.path.insert(0, str(DEFAULT_DB.parent.parent))
    from job_discovery import SEED_COMPANIES
    return [(ats, token, name) for name, ats, token in SEED_COMPANIES] + [
        ("workday", token, name) for name, token in WORKDAY_SEEDS
    ]


def add_verified(store, http, candidates, source, log=print):
    added = 0
    for ats, token, company in candidates:
        count = verify_board(http, ats, token)
        if count is None:
            log(f"  - {ats}:{token}: no board there, skipped")
            continue
        _, created = store.add_board(ats, token, company=company, source=source)
        added += created
        log(f"  {'+' if created else '='} {ats}:{token} ({count} postings)")
    return added


def cmd_add(store, http, targets):
    for target in targets:
        b = board_from_url(target)
        if b:
            add_verified(store, http, [(b[0], b[1], None)], "url")
            continue
        print(f"{target}: reading the site for a careers page ...")
        found = scan_careers_page(http, target)
        if found["boards"]:
            add_verified(store, http, [(a, t, None) for a, t in found["boards"]], "careers-page")
        elif found["jsonld_postings"]:
            page = found["visited"][-1]
            store.add_board("jsonld", page, source="careers-page")
            print(f"  + jsonld:{page} ({len(found['jsonld_postings'])} postings in JobPosting markup)")
        else:
            print(f"  no job board found (looked at: {', '.join(found['visited']) or 'nothing reachable'})")


def main(argv=None):
    ap = argparse.ArgumentParser(prog="python -m job_index")
    ap.add_argument("--db", default=str(DEFAULT_DB))
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("seed")
    p = sub.add_parser("add")
    p.add_argument("targets", nargs="+")
    p = sub.add_parser("discover")
    p.add_argument("source", choices=["commoncrawl"])
    p.add_argument("--ats", required=True, choices=sorted(commoncrawl.QUERIES))
    p.add_argument("--pages", type=int, default=1)
    p.add_argument("--start-page", type=int, default=0)
    p.add_argument("--max-new", type=int, default=200, help="verify at most this many candidates")
    p = sub.add_parser("crawl")
    p.add_argument("--stale-hours", type=float, default=6)
    p.add_argument("--max-boards", type=int)
    p.add_argument("--ats")
    p.add_argument("--workers", type=int, default=8)
    p = sub.add_parser("search")
    p.add_argument("query", nargs="?", default="")
    p.add_argument("--location")
    p.add_argument("--remote", action="store_true")
    p.add_argument("--days", type=int)
    p.add_argument("--limit", type=int, default=20)
    sub.add_parser("stats")
    a = ap.parse_args(argv)

    store = Store(a.db)
    http = PoliteHTTP()
    try:
        if a.cmd == "seed":
            n = add_verified(store, http, seed_boards(), "seed")
            print(f"{n} boards added")
        elif a.cmd == "add":
            cmd_add(store, http, a.targets)
        elif a.cmd == "discover":
            known = {(b["ats"], b["token"]) for b in store.db.execute("SELECT ats, token FROM boards")}
            try:
                found = commoncrawl.discover(http, a.ats, pages=a.pages, start_page=a.start_page)
            except FetchError as e:
                print(f"Common Crawl's index did not answer ({e}). It is often overloaded: try again later.")
                return 1
            fresh = [b for b in found if b not in known][: a.max_new]
            print(f"{len(found)} candidate boards, {len(fresh)} not yet in the index; verifying ...")
            n = add_verified(store, http, [(ats, tok, None) for ats, tok in fresh], "commoncrawl")
            print(f"{n} boards added")
        elif a.cmd == "crawl":
            t = crawl(store, http, stale_hours=a.stale_hours, max_boards=a.max_boards, workers=a.workers, ats=a.ats)
            print(json.dumps(t))
        elif a.cmd == "search":
            rows = store.search(a.query, location=a.location, remote=True if a.remote else None,
                                posted_within_days=a.days, limit=a.limit)
            for r in rows:
                print(f"{(r['posted_at'] or '?'):10}  {r['title'][:60]:60}  {(r['company'] or r['token'])[:20]:20}  "
                      f"{(r['location'] or '')[:30]:30}  {r['url']}")
            print(f"{len(rows)} results")
        elif a.cmd == "stats":
            print(json.dumps(store.stats(), indent=2))
    finally:
        store.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
