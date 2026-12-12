"""Job index: connectors, board detection, storage, dedupe and search.

Offline: a fake HTTP client serves canned responses shaped like the real
feeds (checked live against Greenhouse, Lever, Ashby, SmartRecruiters,
Recruitee and Workday in December 2026).
"""
import datetime as dt
import html
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from job_index import commoncrawl, sources  # noqa: E402
from job_index.crawl import crawl, fetch_board  # noqa: E402
from job_index.detect import boards_in_text, careers_links, jobpostings_in_html, scan_careers_page  # noqa: E402
from job_index.http import FetchError, PoliteHTTP  # noqa: E402
from job_index.store import Store  # noqa: E402


class FakeHTTP:
    """Routes (method, url) to canned JSON/text; anything else is a 404."""

    def __init__(self, routes):
        self.routes = routes
        self.calls = []

    def _get(self, method, url):
        self.calls.append((method, url))
        value = self.routes.get((method, url), self.routes.get(url))
        if isinstance(value, Exception):
            raise value
        return value

    def get_json(self, url, **kw):
        return self._get("GET", url)

    def post_json(self, url, body, **kw):
        key = ("POST", url, body.get("offset"))
        if key in self.routes:
            self.calls.append(key)
            return self.routes[key]
        return self._get("POST", url)

    def get_text(self, url, **kw):
        value = self._get("GET", url)
        if value is None:
            raise FetchError(url, 404)
        return value, url


GH = "https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true"
GH_JOBS = {"jobs": [
    {"id": 101, "title": "Backend Engineer", "company_name": "Acme",
     "location": {"name": "Remote, United States"}, "departments": [{"name": "Engineering"}],
     "absolute_url": "https://job-boards.greenhouse.io/acme/jobs/101",
     "first_published": "2026-11-20T10:00:00-05:00", "updated_at": "2026-11-30T10:00:00-05:00",
     "content": html.escape("<p>Build <strong>APIs</strong> in Go.</p><ul><li>Postgres</li></ul>")},
    {"id": 102, "title": "Product Designer", "company_name": "Acme",
     "location": {"name": "Berlin, Germany"}, "departments": [],
     "absolute_url": "https://job-boards.greenhouse.io/acme/jobs/102",
     "first_published": "2026-12-01T09:00:00Z", "content": html.escape("<p>Design things.</p>")},
]}

WD = "https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/Careers"


class ConnectorTests(unittest.TestCase):
    def test_greenhouse(self):
        jobs = sources.Greenhouse.list_postings(FakeHTTP({GH: GH_JOBS}), "acme")
        self.assertEqual(len(jobs), 2)
        j = jobs[0]
        self.assertEqual((j["external_id"], j["title"], j["company"]), ("101", "Backend Engineer", "Acme"))
        self.assertTrue(j["remote"])
        self.assertEqual(j["posted_at"], "2026-11-20")
        self.assertEqual(j["description"], "Build APIs in Go.\n\n- Postgres")  # unescaped, then tags stripped
        self.assertIsNone(jobs[1]["remote"])

    def test_missing_board_is_none(self):
        self.assertIsNone(sources.Greenhouse.list_postings(FakeHTTP({}), "nope"))
        self.assertIsNone(sources.Lever.list_postings(FakeHTTP({}), "nope"))

    def test_lever(self):
        data = [{"id": "abc", "text": "Data Scientist", "categories": {"location": "London", "team": "Data",
                 "commitment": "Full-time"}, "workplaceType": "remote", "createdAt": 1764547200000,
                 "hostedUrl": "https://jobs.lever.co/acme/abc", "applyUrl": "https://jobs.lever.co/acme/abc/apply",
                 "descriptionPlain": "Intro", "lists": [{"text": "You will", "content": "<li>Model</li>"}],
                 "additionalPlain": "Benefits", "salaryRange": {"min": 90000, "max": 120000, "currency": "GBP",
                                                               "interval": "per-year-salary"}}]
        j = sources.Lever.list_postings(FakeHTTP({"https://api.lever.co/v0/postings/acme?mode=json": data}), "acme")[0]
        self.assertTrue(j["remote"])
        self.assertEqual(j["posted_at"], "2025-12-01")
        self.assertIn("You will\n- Model", j["description"])
        self.assertEqual(j["salary"], "GBP 90,000-120,000 per per-year-salary")

    def test_ashby_skips_unlisted(self):
        url = "https://api.ashbyhq.com/posting-api/job-board/acme?includeCompensation=true"
        data = {"jobs": [
            {"id": "a", "title": "SRE", "isListed": True, "isRemote": True, "location": "Europe",
             "jobUrl": "u", "applyUrl": "u/application", "publishedAt": "2026-01-02T00:00:00Z",
             "descriptionPlain": "Keep it up", "compensation": {"compensationTierSummary": "€80K – €100K"}},
            {"id": "b", "title": "Secret role", "isListed": False},
        ]}
        jobs = sources.Ashby.list_postings(FakeHTTP({url: data}), "acme")
        self.assertEqual([j["title"] for j in jobs], ["SRE"])
        self.assertEqual(jobs[0]["salary"], "€80K – €100K")

    def test_smartrecruiters_pages_and_detail(self):
        base = "https://api.smartrecruiters.com/v1/companies/acme/postings"
        item = lambda i: {"id": str(i), "name": f"Role {i}", "company": {"identifier": "Acme", "name": "Acme"},
                          "location": {"fullLocation": "Paris, France", "remote": False},
                          "releasedDate": "2026-12-01T00:00:00Z", "function": {"label": "Engineering"}}
        http = FakeHTTP({
            f"{base}?limit=100&offset=0": {"totalFound": 101, "content": [item(i) for i in range(100)]},
            f"{base}?limit=100&offset=100": {"totalFound": 101, "content": [item(100)]},
            f"{base}/0": {"applyUrl": "https://jobs.smartrecruiters.com/acme/0/apply",
                          "jobAd": {"sections": {"jobDescription": {"title": "The job", "text": "<p>Do it</p>"}}}},
        })
        postings, complete = fetch_board(http, "smartrecruiters", "acme", detail_budget=1)
        self.assertEqual(len(postings), 101)
        self.assertTrue(complete)
        self.assertEqual(postings[0]["description"], "The job\nDo it")
        self.assertIsNone(postings[1]["description"])  # budget spent: next crawl fills it

    def test_workday_paging_detail_and_dates(self):
        page = lambda ids: {"total": 3 if 0 in ids else 0, "jobPostings": [
            {"title": f"Engineer {i}", "externalPath": f"/job/Austin-TX/Engineer-{i}_JR{i}",
             "locationsText": "Austin, TX" if i else "2 Locations", "postedOn": "Posted 3 Days Ago"} for i in ids]}
        http = FakeHTTP({
            ("POST", f"{WD}/jobs", 0): page([0, 1]),
            ("POST", f"{WD}/jobs", 2): page([2]),
            f"{WD}/job/Austin-TX/Engineer-0_JR0": {
                "jobPostingInfo": {"jobDescription": "<p>Chips</p>", "location": "Austin, TX",
                                   "additionalLocations": ["Remote, US"], "timeType": "Full time",
                                   "startDate": "2026-12-02"},
                "hiringOrganization": {"name": "Acme Corp"}},
        })
        sources.WORKDAY_PAGE = 2
        try:
            postings, complete = fetch_board(http, "workday", "acme.wd5.myworkdayjobs.com/acme/Careers", detail_budget=1)
        finally:
            sources.WORKDAY_PAGE = 20
        self.assertTrue(complete)
        self.assertEqual([p["external_id"] for p in postings], ["JR0", "JR1", "JR2"])
        p0 = postings[0]
        self.assertEqual(p0["location"], "Austin, TX; Remote, US")  # "2 Locations" replaced by the detail
        self.assertTrue(p0["remote"])
        # The legal entity in hiringOrganization is not used: the board's company name is.
        self.assertEqual((p0["description"], p0["company"], p0["posted_at"]), ("Chips", None, "2026-12-02"))
        self.assertEqual(p0["url"], "https://acme.wd5.myworkdayjobs.com/Careers/job/Austin-TX/Engineer-0_JR0")
        self.assertNotIn("_path", p0)

    def test_workday_posted_on(self):
        today = dt.date(2026, 12, 5)
        self.assertEqual(sources.workday_posted_on("Posted Today", today), "2026-12-05")
        self.assertEqual(sources.workday_posted_on("Posted Yesterday", today), "2026-12-04")
        self.assertEqual(sources.workday_posted_on("Posted 3 Days Ago", today), "2026-12-02")
        self.assertIsNone(sources.workday_posted_on("Posted 30+ Days Ago", today))


class DetectTests(unittest.TestCase):
    def test_board_urls(self):
        cases = {
            "https://boards.greenhouse.io/acme/jobs/123": ("greenhouse", "acme"),
            "https://job-boards.greenhouse.io/acme": ("greenhouse", "acme"),
            '<script src="https://boards.greenhouse.io/embed/job_board/js?for=acmeco"></script>': ("greenhouse", "acmeco"),
            "https://jobs.lever.co/Acme/abc-123/apply": ("lever", "acme"),
            "https://jobs.ashbyhq.com/acme.io/role": ("ashby", "acme.io"),
            "https://careers.smartrecruiters.com/AcmeInc": ("smartrecruiters", "acmeinc"),
            "https://apply.workable.com/acme/j/ABC123/": ("workable", "acme"),
            "https://acme.recruitee.com/o/engineer": ("recruitee", "acme"),
            "https://acme.wd5.myworkdayjobs.com/en-US/Acme_Careers/job/X_JR1":
                ("workday", "acme.wd5.myworkdayjobs.com/acme/Acme_Careers"),
            "https://acme.wd1.myworkdayjobs.com/External": ("workday", "acme.wd1.myworkdayjobs.com/acme/External"),
        }
        for text, want in cases.items():
            self.assertEqual(boards_in_text(text)[:1], [want], text)

    def test_not_boards(self):
        self.assertEqual(boards_in_text("https://boards.greenhouse.io/embed/job_app?token=1"), [])
        self.assertEqual(boards_in_text("https://www.recruitee.com/pricing https://example.com/careers"), [])

    def test_jsonld(self):
        page = """<script type="application/ld+json">{"@context":"https://schema.org","@graph":[
          {"@type":"Organization","name":"Acme"},
          {"@type":"JobPosting","title":"Nurse","identifier":{"value":"N-7"},"datePosted":"2026-11-30",
           "hiringOrganization":{"name":"Acme Health"},"employmentType":["FULL_TIME"],
           "jobLocation":{"address":{"addressLocality":"Pune","addressCountry":"IN"}},
           "description":"&lt;p&gt;Care&lt;/p&gt;"}]}</script>"""
        [p] = jobpostings_in_html(page, "https://acme.test/careers")
        self.assertEqual((p["external_id"], p["title"], p["company"], p["location"]),
                         ("N-7", "Nurse", "Acme Health", "Pune, IN"))
        self.assertEqual(p["url"], "https://acme.test/careers")

    def test_careers_page_scan_follows_careers_link(self):
        http = FakeHTTP({
            "https://acme.test": '<a href="/about">About</a><a href="/company/careers">Careers</a>'
                                 '<a href="https://other.test/jobs">Jobs elsewhere</a>',
            "https://acme.test/company/careers": '<iframe src="https://jobs.lever.co/acme"></iframe>',
        })
        found = scan_careers_page(http, "acme.test")
        self.assertEqual(found["boards"], [("lever", "acme")])
        self.assertEqual(careers_links(http.routes["https://acme.test"], "https://acme.test"),
                         ["https://acme.test/company/careers"])

    def test_commoncrawl_parsing(self):
        cdx = "\n".join(json.dumps({"url": u}) for u in [
            "https://jobs.lever.co/acme/1", "https://jobs.lever.co/acme/2", "https://jobs.lever.co/beta",
        ]) + "\nnot json\n"
        self.assertEqual(commoncrawl.boards_from_cdx(cdx, "lever"), [("lever", "acme"), ("lever", "beta")])


class StoreTests(unittest.TestCase):
    def setUp(self):
        self.store = Store(":memory:")
        self.addCleanup(self.store.close)
        self.gh, _ = self.store.add_board("greenhouse", "acme", company="Acme")

    def save(self, postings, **kw):
        return self.store.save_board_postings(self.gh, postings, company="Acme", **kw)

    def test_new_update_close_reopen(self):
        p = sources.Greenhouse.list_postings(FakeHTTP({GH: GH_JOBS}), "acme")
        self.assertEqual(self.save(p, now=1)["new"], 2)
        s = self.save(p[:1], now=2)
        self.assertEqual((s["updated"], s["closed"]), (1, 1))
        self.assertEqual([r["title"] for r in self.store.search("")], ["Backend Engineer"])
        self.assertEqual(self.save(p, now=3)["reopened"], 1)

    def test_partial_crawl_closes_nothing(self):
        p = sources.Greenhouse.list_postings(FakeHTTP({GH: GH_JOBS}), "acme")
        self.save(p)
        self.assertEqual(self.save(p[:1], complete=False)["closed"], 0)

    def test_description_kept_when_feed_omits_it(self):
        p = sources.Greenhouse.list_postings(FakeHTTP({GH: GH_JOBS}), "acme")
        self.save(p)
        self.save([dict(p[0], description=None)])
        self.assertIn("Go", self.store.search("backend")[0]["description"])

    def test_search_ranking_filters_and_dedupe(self):
        self.save(sources.Greenhouse.list_postings(FakeHTTP({GH: GH_JOBS}), "acme"))
        other, _ = self.store.add_board("jsonld", "https://acme.test/careers")
        # The same Backend Engineer job also published on the company's own site.
        self.store.save_board_postings(other, [sources.posting(
            external_id="x", title="Backend Engineer", company="Acme, Inc.", location="Remote, United States",
            url="https://acme.test/careers#x")])
        self.store.save_board_postings(other, [sources.posting(
            external_id="y", title="Office Manager", company="Acme", location="Berlin",
            description="Supports the backend team")], complete=False)
        hits = self.store.search("backend")
        self.assertEqual([h["title"] for h in hits], ["Backend Engineer", "Office Manager"])  # title beats description
        self.assertEqual(len(self.store.search("")), 3)  # 4 postings, one duplicate
        self.assertEqual([h["title"] for h in self.store.search("", location="berlin")], ["Product Designer", "Office Manager"])
        self.assertEqual([h["title"] for h in self.store.search("", remote=True)], ["Backend Engineer"])
        self.assertEqual(self.store.search("c++ \"go"), [])  # punctuation is not FTS syntax

    def test_query_terms(self):
        q = Store._fts_query
        self.assertEqual(q("c++ node.js React"), '"c" "node js" "React"*')
        self.assertEqual(q('"; DROP --'), '"DROP"*')
        self.save([sources.posting(external_id="1", title="Embedded C++ Engineer", location="Munich"),
                   sources.posting(external_id="2", title="Customer Success Lead", location="Munich",
                                   description="Our embedded team ships hardware.")])
        self.assertEqual([h["title"] for h in self.store.search("c++ embedded")], ["Embedded C++ Engineer"])

    def test_title_with_every_word_comes_first(self):
        self.save([sources.posting(external_id="1", title="Software Asset Management Analyst", location="Remote",
                                   description="Works with every software engineer. " * 20),
                   sources.posting(external_id="2", title="Software Engineer", location="Remote")])
        self.assertEqual([h["title"] for h in self.store.search("software engineer")],
                         ["Software Engineer", "Software Asset Management Analyst"])

    def test_board_goes_after_repeated_not_found(self):
        for _ in range(2):
            self.assertEqual(self.store.board_failed(self.gh, "404", not_found=True), "error")
        self.assertEqual(self.store.board_failed(self.gh, "404", not_found=True), "gone")
        self.assertEqual(self.store.boards_due(), [])


class CrawlTests(unittest.TestCase):
    def test_crawl_updates_store_and_survives_failures(self):
        store = Store(":memory:")
        self.addCleanup(store.close)
        store.add_board("greenhouse", "acme", company="Acme")
        store.add_board("greenhouse", "broken")
        store.add_board("lever", "missing")
        http = FakeHTTP({
            GH: GH_JOBS,
            "https://boards-api.greenhouse.io/v1/boards/broken/jobs?content=true": FetchError("x", 503),
        })
        t = crawl(store, http, workers=2, log=lambda *_: None)
        self.assertEqual((t["ok"], t["failed"], t["new"]), (1, 2, 2))
        self.assertEqual(store.stats()["open_postings"], 2)
        # Failures are retried on the normal schedule, not hammered on every run.
        self.assertEqual(store.boards_due(), [])
        statuses = {r["token"]: r["status"] for r in store.db.execute("SELECT token, status FROM boards")}
        self.assertEqual(statuses, {"acme": "ok", "broken": "error", "missing": "error"})
        self.assertEqual(len(store.boards_due(stale_hours=0)), 3)


class PoliteHTTPTests(unittest.TestCase):
    def test_retries_then_succeeds_and_spaces_requests(self):
        sleeps = []
        http = PoliteHTTP(min_interval=0, retries=2, backoff=1, sleep=sleeps.append)

        class Res:
            def __init__(self, code):
                self.status_code, self.headers, self.ok = code, {"Retry-After": "7"} if code == 429 else {}, code < 400

        replies = [Res(503), Res(429), Res(200)]
        http.session.request = lambda *a, **k: replies.pop(0)
        self.assertEqual(http.request("GET", "https://x.test/").status_code, 200)
        self.assertEqual(sleeps, [1, 7])  # backoff, then the server's Retry-After

    def test_gives_up(self):
        http = PoliteHTTP(min_interval=0, retries=1, backoff=0, sleep=lambda s: None)

        class Res:
            status_code, headers, ok = 503, {}, False

        http.session.request = lambda *a, **k: Res()
        with self.assertRaises(FetchError):
            http.request("GET", "https://x.test/")


if __name__ == "__main__":
    unittest.main()


class FeedTests(unittest.TestCase):
    """The dashboard feed built on the index (backend/app.py)."""

    @classmethod
    def setUpClass(cls):
        import app
        cls.app = app

    def test_one_company_does_not_fill_the_page(self):
        rows = [{"company": "Big", "title": f"Job {i}"} for i in range(10)] + [{"company": "Small", "title": "Only job"}]
        page = self.app._spread_companies(rows, 4)
        self.assertEqual([r["company"] for r in page], ["Big", "Big", "Small", "Big"])

    def test_match_score_needs_skills(self):
        self.assertIsNone(self.app._skill_match_score([], []))
        self.assertEqual(self.app._skill_match_score(["python"], ["python", "go"]), 50)
        self.assertEqual(self.app._skill_match_score(["a"] * 10, [str(i) for i in range(30)]), 100)
