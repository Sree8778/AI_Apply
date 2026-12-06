"""A polite HTTP client for crawling public job-board feeds.

Every request goes through one place so the crawler stays a good citizen:
at most one request per `min_interval` seconds to any one host (shared
across threads), retries with exponential backoff on 429/5xx/timeouts,
honouring Retry-After, and a generic User-Agent that identifies the
crawler but carries nothing about the user.
"""
import threading
import time
from urllib.parse import urlsplit

import requests

USER_AGENT = "EzMatchJobIndex/0.1 (job board indexer)"
RETRY_STATUSES = {429, 500, 502, 503, 504}


class FetchError(Exception):
    def __init__(self, url, status=None, message=""):
        super().__init__(f"{status or 'error'} for {url}: {message}".strip())
        self.url = url
        self.status = status


class PoliteHTTP:
    def __init__(self, min_interval=1.0, retries=3, timeout=20, backoff=2.0, sleep=time.sleep):
        self.session = requests.Session()
        self.session.headers["User-Agent"] = USER_AGENT
        self.min_interval = min_interval
        self.retries = retries
        self.timeout = timeout
        self.backoff = backoff
        self._sleep = sleep
        self._lock = threading.Lock()
        self._host_locks = {}
        self._next_at = {}

    def _wait_turn(self, host):
        with self._lock:
            lock = self._host_locks.setdefault(host, threading.Lock())
        with lock:  # one request at a time per host, spaced min_interval apart
            delay = self._next_at.get(host, 0) - time.monotonic()
            if delay > 0:
                self._sleep(delay)
            self._next_at[host] = time.monotonic() + self.min_interval

    def request(self, method, url, **kw):
        host = urlsplit(url).hostname or ""
        kw.setdefault("timeout", self.timeout)
        last = None
        for attempt in range(self.retries + 1):
            self._wait_turn(host)
            try:
                res = self.session.request(method, url, **kw)
            except requests.RequestException as e:
                last = FetchError(url, None, str(e))
            else:
                if res.status_code not in RETRY_STATUSES:
                    return res
                last = FetchError(url, res.status_code, "retryable")
                retry_after = res.headers.get("Retry-After", "")
                if retry_after.isdigit() and attempt < self.retries:
                    self._sleep(min(int(retry_after), 120))
                    continue
            if attempt < self.retries:
                self._sleep(self.backoff * (2 ** attempt))
        raise last

    def get_json(self, url, **kw):
        res = self.request("GET", url, **kw)
        if res.status_code == 404:
            return None
        if not res.ok:
            raise FetchError(url, res.status_code, res.text[:200])
        return res.json()

    def post_json(self, url, body, **kw):
        res = self.request("POST", url, json=body, **kw)
        if res.status_code == 404:
            return None
        if not res.ok:
            raise FetchError(url, res.status_code, res.text[:200])
        return res.json()

    def get_text(self, url, **kw):
        res = self.request("GET", url, **kw)
        if not res.ok:
            raise FetchError(url, res.status_code, "")
        return res.text, res.url
