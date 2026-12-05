"""
Backend request authentication. Before this module existed, every route in
app.py trusted whatever `userId` a caller put in a query string or JSON
body, with zero verification -- meaning anyone could read or modify any
other user's watchlist, inbox, or auto-apply status just by knowing (or
guessing) their Firebase uid. This verifies the caller actually IS who they
claim to be, using the same Firebase project the frontend already
authenticates against.

Reuses firestore_client.py's existing firebase_admin.initialize_app()
pattern (Application Default Credentials) rather than a second init path --
firebase_admin.initialize_app() is itself idempotent-safe to call from here
too (it raises ValueError if an app is already initialized under the same
name, which we guard against below), so either module can run first.
"""
import firebase_admin
from firebase_admin import auth as firebase_auth


def _ensure_app():
    try:
        firebase_admin.get_app()
    except ValueError:
        firebase_admin.initialize_app()


def verify_request_user(request):
    """
    Returns the verified Firebase uid for this request, or None if the
    Authorization header is missing, malformed, or the token doesn't
    verify. Never raises -- callers check for None and respond
    accordingly (401) rather than getting an unhandled exception.
    """
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None
    token = header[len("Bearer "):].strip()
    if not token:
        return None
    try:
        _ensure_app()
        decoded = firebase_auth.verify_id_token(token)
        return decoded.get("uid")
    except Exception:
        return None
