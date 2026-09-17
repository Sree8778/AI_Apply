"""
Server-side Firestore access for the job discovery pipeline (watchlist +
seen-job cache). Separate from the frontend's direct client-side Firestore
usage in dashboard/src/firebase.js -- this is the backend's own connection,
used by the Cloud-Scheduler-triggered discovery run which has no browser
session to piggyback on.

Uses Application Default Credentials: on Cloud Run this is the service
account already attached to the service (which already has the `editor`
role covering Firestore, so no new IAM grant was needed); locally it uses
whatever `gcloud auth application-default login` account is active.
"""
import firebase_admin
from firebase_admin import firestore

_app = None


def get_db():
    global _app
    if _app is None:
        _app = firebase_admin.initialize_app()
    return firestore.client()


def get_watchlist(uid):
    doc = get_db().collection("job_watchlist").document(uid).get()
    if not doc.exists:
        return []
    return doc.to_dict().get("companies", [])


def add_to_watchlist(uid, company_entry):
    ref = get_db().collection("job_watchlist").document(uid)
    doc = ref.get()
    companies = doc.to_dict().get("companies", []) if doc.exists else []
    if any(c.get("boardToken") == company_entry["boardToken"] and c.get("atsType") == company_entry["atsType"] for c in companies):
        return companies  # already watching this one, no-op
    companies.append(company_entry)
    ref.set({"companies": companies}, merge=True)
    return companies


def remove_from_watchlist(uid, company_id):
    ref = get_db().collection("job_watchlist").document(uid)
    doc = ref.get()
    if not doc.exists:
        return []
    companies = [c for c in doc.to_dict().get("companies", []) if c.get("id") != company_id]
    ref.set({"companies": companies})
    return companies


def get_all_watchlist_users():
    """Enumerates every user with a watchlist -- used by the discovery run,
    which has no single logged-in user context (it's triggered by Cloud
    Scheduler, not a browser session)."""
    return [doc.id for doc in get_db().collection("job_watchlist").stream()]


def filter_new_jobs(uid, jobs):
    """Given freshly-fetched jobs for one company, returns only the ones not
    already recorded as seen for this user, and records them as seen."""
    jobs_ref = get_db().collection("discovered_jobs").document(uid).collection("jobs")
    new_jobs = []
    for job in jobs:
        doc_ref = jobs_ref.document(job["id"])
        if doc_ref.get().exists:
            continue
        job_with_meta = {**job, "firstSeenAt": firestore.SERVER_TIMESTAMP}
        doc_ref.set(job_with_meta)
        new_jobs.append(job)
    return new_jobs


def mark_job_applied(uid, job_id):
    doc_ref = get_db().collection("discovered_jobs").document(uid).collection("jobs").document(job_id)
    if not doc_ref.get().exists:
        raise ValueError(f"No discovered job {job_id} found for this user")
    doc_ref.set({"appliedAt": firestore.SERVER_TIMESTAMP}, merge=True)


def get_feed(uid, limit=100):
    docs = (
        get_db().collection("discovered_jobs").document(uid).collection("jobs")
        .order_by("firstSeenAt", direction=firestore.Query.DESCENDING)
        .limit(limit)
        .stream()
    )
    results = []
    for d in docs:
        data = d.to_dict()
        ts = data.get("firstSeenAt")
        data["firstSeenAt"] = ts.isoformat() if hasattr(ts, "isoformat") else None
        applied_ts = data.get("appliedAt")
        data["appliedAt"] = applied_ts.isoformat() if hasattr(applied_ts, "isoformat") else None
        results.append(data)
    return results


# --- Tracker inbox ---------------------------------------------------------
# A per-user masking email alias for job applications, so recruiter replies
# (verification, rejection, interview, offer, etc.) can be received and
# auto-categorized without exposing the candidate's real inbox. Requires an
# inbound-email provider (e.g. SendGrid Inbound Parse) configured to POST to
# /api/inbox/receive for a domain the user controls DNS for -- see
# INBOX_DOMAIN below. The alias/messages data model works independently of
# that setup and can be exercised with synthetic messages before it exists.

import os
import re


def _inbox_domain():
    # Deliberately obvious-placeholder default so an unconfigured deployment
    # never silently hands out an alias that looks real but receives nothing.
    return os.environ.get("INBOX_DOMAIN", "inbox.configure-me.example")


def get_or_create_inbox_alias(uid, candidate_name):
    """
    Returns this user's stable inbox alias, generating and persisting one on
    first call. Deterministic per uid (not per call) so the SAME alias is
    always returned -- an application submitted today and one submitted next
    month both need to route replies to the same place.
    """
    ref = get_db().collection("user_settings").document(uid)
    doc = ref.get()
    existing = doc.to_dict().get("inboxAlias") if doc.exists else None
    if existing:
        return existing

    slug = re.sub(r"[^a-z.]", "", (candidate_name or "candidate").lower().replace(" ", ".")) or "candidate"
    alias = f"{slug}.{uid[:8]}@{_inbox_domain()}"
    ref.set({"inboxAlias": alias}, merge=True)
    return alias


def store_inbox_message(uid, message):
    """
    message: {from, subject, bodyText, category}. Adds receivedAt server-side
    and defaults read=False; Firestore assigns the document id (no natural
    idempotency key exists for inbound email without also hashing the raw
    payload, which isn't needed yet -- duplicate delivery from the provider,
    if it ever happens, just shows a duplicate message rather than corrupting
    anything).
    """
    doc_ref = get_db().collection("inbox_messages").document(uid).collection("messages").document()
    doc_ref.set({
        "from": message.get("from", ""),
        "subject": message.get("subject", ""),
        "bodyText": message.get("bodyText", ""),
        "category": message.get("category", "Other"),
        "receivedAt": firestore.SERVER_TIMESTAMP,
        "read": False,
    })
    return doc_ref.id


def get_inbox_messages(uid, category=None, limit=200):
    # Filtering by category in Python rather than a Firestore .where()
    # combined with .order_by() on a different field -- that combination
    # requires a manually-created composite index (confirmed real: Firestore
    # refuses the query outright without one, pointing at a Firebase Console
    # setup step). A single user's inbox is small enough that fetching by
    # the single-field, no-index-needed receivedAt order and filtering
    # afterward is simpler and needs no extra infrastructure step.
    docs = (
        get_db().collection("inbox_messages").document(uid).collection("messages")
        .order_by("receivedAt", direction=firestore.Query.DESCENDING)
        .limit(limit if not category or category == "All" else limit * 4)
        .stream()
    )
    results = []
    for d in docs:
        data = d.to_dict()
        data["id"] = d.id
        ts = data.get("receivedAt")
        data["receivedAt"] = ts.isoformat() if hasattr(ts, "isoformat") else None
        if category and category != "All" and data.get("category") != category:
            continue
        results.append(data)
        if len(results) >= limit:
            break
    return results
