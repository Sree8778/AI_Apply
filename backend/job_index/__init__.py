"""EzMatch job index: collects postings from public job-board feeds into a
local, searchable, deduplicated SQLite index. See __main__.py for the CLI."""
from .store import Store, DEFAULT_DB  # noqa: F401
