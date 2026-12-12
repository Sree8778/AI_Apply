"""SQLite storage for the job index.

boards    one row per (ats, token): the company, crawl health and timing.
postings  one row per (board, external_id). first_seen/last_seen record
          when the crawler saw it; closed_at is set when a complete crawl
          of its board no longer lists it (and cleared if it comes back).
          dedupe_key = normalised company + title + location, so the same
          job published on two boards (a Greenhouse board and a
          JSON-LD careers page, say) shows up once in search.
postings_fts  full-text index over title, company, location, description.
"""
import hashlib
import os
import re
import sqlite3
import threading
import time
from pathlib import Path

DEFAULT_DB = Path(os.environ.get("JOB_INDEX_DB") or Path(__file__).resolve().parent.parent / "data" / "job_index.sqlite3")

SCHEMA = """
CREATE TABLE IF NOT EXISTS boards (
  id INTEGER PRIMARY KEY,
  ats TEXT NOT NULL,
  token TEXT NOT NULL,
  company TEXT,
  source TEXT,                 -- how it was found: seed, url, careers-page, commoncrawl, slug-probe
  status TEXT NOT NULL DEFAULT 'new',   -- new | ok | error | gone
  failures INTEGER NOT NULL DEFAULT 0,
  open_postings INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  added_at REAL NOT NULL,
  last_crawled_at REAL,
  UNIQUE (ats, token)
);
CREATE TABLE IF NOT EXISTS postings (
  id INTEGER PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id),
  external_id TEXT NOT NULL,
  title TEXT NOT NULL,
  company TEXT,
  location TEXT,
  remote INTEGER,
  department TEXT,
  employment_type TEXT,
  url TEXT,
  apply_url TEXT,
  posted_at TEXT,
  description TEXT,
  salary TEXT,
  dedupe_key TEXT NOT NULL,
  first_seen REAL NOT NULL,
  last_seen REAL NOT NULL,
  closed_at REAL,
  UNIQUE (board_id, external_id)
);
CREATE INDEX IF NOT EXISTS postings_open ON postings (closed_at, posted_at);
CREATE INDEX IF NOT EXISTS postings_dedupe ON postings (dedupe_key);
CREATE VIRTUAL TABLE IF NOT EXISTS postings_fts USING fts5 (
  title, company, location, description, content='postings', content_rowid='id',
  tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS postings_ai AFTER INSERT ON postings BEGIN
  INSERT INTO postings_fts (rowid, title, company, location, description)
  VALUES (new.id, new.title, new.company, new.location, new.description);
END;
CREATE TRIGGER IF NOT EXISTS postings_ad AFTER DELETE ON postings BEGIN
  INSERT INTO postings_fts (postings_fts, rowid, title, company, location, description)
  VALUES ('delete', old.id, old.title, old.company, old.location, old.description);
END;
CREATE TRIGGER IF NOT EXISTS postings_au AFTER UPDATE OF title, company, location, description ON postings BEGIN
  INSERT INTO postings_fts (postings_fts, rowid, title, company, location, description)
  VALUES ('delete', old.id, old.title, old.company, old.location, old.description);
  INSERT INTO postings_fts (rowid, title, company, location, description)
  VALUES (new.id, new.title, new.company, new.location, new.description);
END;
"""

FIELDS = ("title", "company", "location", "remote", "department", "employment_type",
          "url", "apply_url", "posted_at", "description", "salary")
GONE_AFTER_FAILURES = 3


def _norm(s):
    s = (s or "").lower()
    s = re.sub(r"\b(inc|llc|ltd|gmbh|corp|corporation|co)\b\.?", " ", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def dedupe_key(company, title, location):
    raw = "|".join(_norm(x) for x in (company, title, location))
    return hashlib.sha1(raw.encode()).hexdigest()[:20]


class Store:
    def __init__(self, path=DEFAULT_DB):
        self.path = str(path)
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(self.path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.lock = threading.RLock()  # one connection, shared by web-server threads
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.executescript(SCHEMA)

    def close(self):
        self.db.close()

    # ------------------------------------------------------------ boards

    def add_board(self, ats, token, company=None, source=None):
        """Adds a board if new. Returns (board_id, created)."""
        cur = self.db.execute(
            "INSERT OR IGNORE INTO boards (ats, token, company, source, added_at) VALUES (?,?,?,?,?)",
            (ats, token, company, source, time.time()),
        )
        if cur.rowcount == 0 and company:
            self.db.execute("UPDATE boards SET company = COALESCE(company, ?) WHERE ats=? AND token=?", (company, ats, token))
        self.db.commit()
        row = self.db.execute("SELECT id FROM boards WHERE ats=? AND token=?", (ats, token)).fetchone()
        return row["id"], cur.rowcount == 1

    def boards_due(self, stale_hours=6, limit=None, ats=None):
        """Boards to crawl: never crawled first, then the stalest; 'gone' boards skipped."""
        cutoff = time.time() - stale_hours * 3600
        sql = ("SELECT * FROM boards WHERE status != 'gone' AND (last_crawled_at IS NULL OR last_crawled_at < ?)"
               + (" AND ats = ?" if ats else "")
               + " ORDER BY last_crawled_at IS NOT NULL, last_crawled_at" + (" LIMIT ?" if limit else ""))
        args = [cutoff] + ([ats] if ats else []) + ([limit] if limit else [])
        return [dict(r) for r in self.db.execute(sql, args)]

    def board_failed(self, board_id, error, not_found=False):
        row = self.db.execute("SELECT failures FROM boards WHERE id=?", (board_id,)).fetchone()
        failures = row["failures"] + 1
        status = "gone" if not_found and failures >= GONE_AFTER_FAILURES else "error"
        self.db.execute(
            "UPDATE boards SET failures=?, status=?, last_error=?, last_crawled_at=? WHERE id=?",
            (failures, status, str(error)[:500], time.time(), board_id),
        )
        self.db.commit()
        return status

    # ------------------------------------------------------------ postings

    def described_ids(self, board_id):
        """Postings of this board that already have a description."""
        return {r[0] for r in self.db.execute(
            "SELECT external_id FROM postings WHERE board_id=? AND description IS NOT NULL", (board_id,)
        )}

    def save_board_postings(self, board_id, postings, company=None, complete=True, now=None):
        """Upserts a board's current postings. With complete=True (the whole
        board was read), postings it no longer lists are closed.
        Returns {"new": n, "updated": n, "closed": n, "reopened": n}."""
        now = now or time.time()
        stats = {"new": 0, "updated": 0, "closed": 0, "reopened": 0}
        seen = set()
        with self.db:
            for p in postings:
                ext = str(p["external_id"])
                if not ext or ext in seen or not p.get("title"):
                    continue
                seen.add(ext)
                vals = {k: p.get(k) for k in FIELDS}
                vals["company"] = vals["company"] or company
                vals["remote"] = None if vals["remote"] is None else int(bool(vals["remote"]))
                key = dedupe_key(vals["company"], vals["title"], vals["location"])
                row = self.db.execute(
                    "SELECT id, closed_at FROM postings WHERE board_id=? AND external_id=?", (board_id, ext)
                ).fetchone()
                if row is None:
                    cols = ", ".join(FIELDS)
                    self.db.execute(
                        f"INSERT INTO postings (board_id, external_id, {cols}, dedupe_key, first_seen, last_seen)"
                        f" VALUES (?, ?, {', '.join('?' * len(FIELDS))}, ?, ?, ?)",
                        (board_id, ext, *vals.values(), key, now, now),
                    )
                    stats["new"] += 1
                else:
                    # A field the list feed lacks (a detail-only description)
                    # is kept rather than overwritten with None.
                    sets = ", ".join(f"{k} = COALESCE(?, {k})" for k in FIELDS)
                    self.db.execute(
                        f"UPDATE postings SET {sets}, dedupe_key=?, last_seen=?, closed_at=NULL WHERE id=?",
                        (*vals.values(), key, now, row["id"]),
                    )
                    stats["reopened" if row["closed_at"] else "updated"] += 1
            if complete:
                ids = list(seen)
                placeholders = ",".join("?" * len(ids)) or "''"
                cur = self.db.execute(
                    f"UPDATE postings SET closed_at=? WHERE board_id=? AND closed_at IS NULL"
                    f" AND external_id NOT IN ({placeholders})",
                    (now, board_id, *ids),
                )
                stats["closed"] = cur.rowcount
            open_count = self.db.execute(
                "SELECT COUNT(*) FROM postings WHERE board_id=? AND closed_at IS NULL", (board_id,)
            ).fetchone()[0]
            self.db.execute(
                "UPDATE boards SET status='ok', failures=0, last_error=NULL, last_crawled_at=?, open_postings=?,"
                " company=COALESCE(company, ?) WHERE id=?",
                (now, open_count, company, board_id),
            )
        return stats

    # ------------------------------------------------------------ search

    @staticmethod
    def _fts_query(text):
        words = re.findall(r"[\w+#.]+", text or "")
        # Each word quoted, so punctuation is never FTS syntax. Words of 3+
        # letters are prefixes ("react" matches "reactjs"); shorter ones are
        # exact, because the tokenizer drops "+" and "#": "c++" is indexed as
        # "c", and a prefix "c"* would match every word starting with c.
        # "node.js" is indexed as two words, so it becomes the phrase "node js".
        terms = []
        for w in words:
            parts = re.findall(r"[^\W_]+", w)
            if parts:
                terms.append('"' + " ".join(parts) + '"' + ("*" if len(parts[-1]) >= 3 else ""))
        return " ".join(terms)

    def search(self, *a, **kw):
        with self.lock:
            return self._search(*a, **kw)

    def _search(self, query="", location=None, remote=None, ats=None, company=None,
               posted_within_days=None, limit=30, offset=0):
        where = ["p.closed_at IS NULL"]
        args = []
        joins = "FROM postings p JOIN boards b ON b.id = p.board_id"
        prefix, score = "", "0.0"
        fts = self._fts_query(query)
        if fts:
            # bm25() only works in a plain query over the FTS table, so the
            # matches are scored first. Title hits count far more than a
            # word in the description.
            prefix = ("WITH hits AS MATERIALIZED (SELECT rowid AS id, bm25(postings_fts, 10.0, 4.0, 2.0, 1.0) AS s"
                      " FROM postings_fts WHERE postings_fts MATCH ?) ")
            joins += " JOIN hits h ON h.id = p.id"
            args.append(fts)
            score = "h.s"
        # Postings whose TITLE has every search word come first: a long
        # description repeating "software engineer" should not put a
        # "Software Asset Management Analyst" above an actual engineer job.
        title_words = [w for w in re.findall(r"[^\W_]+", (query or "").lower()) if len(w) >= 2][:6]
        title_tier = "0"
        if title_words:
            title_tier = "CASE WHEN " + " AND ".join("instr(lower(p.title), ?) > 0" for _ in title_words) + " THEN 0 ELSE 1 END"
            args.extend(title_words)
        if location:
            where.append("p.location LIKE ?")
            args.append(f"%{location}%")
        if remote is not None:
            where.append("p.remote = 1" if remote else "(p.remote IS NULL OR p.remote = 0)")
        if ats:
            where.append("b.ats = ?")
            args.append(ats)
        if company:
            where.append("p.company LIKE ?")
            args.append(f"%{company}%")
        if posted_within_days:
            where.append("COALESCE(p.posted_at, date(p.first_seen, 'unixepoch')) >= date('now', ?)")
            args.append(f"-{int(posted_within_days)} days")
        # One row per dedupe_key (the same job on two boards), best match first.
        sql = (
            f"SELECT p.*, b.ats, b.token, {score} AS score, {title_tier} AS title_tier,"
            f" ROW_NUMBER() OVER (PARTITION BY p.dedupe_key ORDER BY p.posted_at DESC, p.id) AS dup_rank"
            f" {joins} WHERE {' AND '.join(where)}"
        )
        rows = self.db.execute(
            f"{prefix}SELECT * FROM ({sql}) WHERE dup_rank = 1"
            f" ORDER BY title_tier, score, posted_at IS NULL, posted_at DESC, first_seen DESC LIMIT ? OFFSET ?",
            (*args, limit, offset),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d.pop("dup_rank", None)
            d.pop("score", None)
            d.pop("title_tier", None)
            d["remote"] = None if d["remote"] is None else bool(d["remote"])
            out.append(d)
        return out

    def stats(self):
        with self.lock:
            return self._stats()

    def _stats(self):
        q = lambda sql: self.db.execute(sql).fetchall()
        return {
            "boards": {r[0]: r[1] for r in q("SELECT status, COUNT(*) FROM boards GROUP BY status")},
            "boards_by_ats": {r[0]: r[1] for r in q("SELECT ats, COUNT(*) FROM boards GROUP BY ats")},
            "open_postings": q("SELECT COUNT(*) FROM postings WHERE closed_at IS NULL")[0][0],
            "open_postings_deduped": q("SELECT COUNT(DISTINCT dedupe_key) FROM postings WHERE closed_at IS NULL")[0][0],
            "closed_postings": q("SELECT COUNT(*) FROM postings WHERE closed_at IS NOT NULL")[0][0],
            "with_description": q("SELECT COUNT(*) FROM postings WHERE closed_at IS NULL AND description IS NOT NULL")[0][0],
        }
