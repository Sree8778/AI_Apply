"""
Symmetric encryption for the handful of fields this app must never write to
Firestore in plaintext: applicationDefaults.atsAccountPassword (the
password used to create/log into accounts on third-party ATS sites on the
candidate's behalf) and the user's own Gemini apiKey.

Deliberately NOT trying to solve every threat model at once: this protects
the field values in the cloud database and in transit to/from it, so a
compromised or misconfigured Firestore instance (or, historically here, a
too-broadly-readable collection -- see the ai_apply_users vs. users fix)
doesn't hand out real credentials. It does NOT try to protect against local
device compromise -- localStorage/chrome.storage.local on the user's own
machine still hold the plaintext, by deliberate scope decision (see the
plan this was built from for the reasoning).

Uses Fernet (AES-128-CBC + HMAC, authenticated symmetric encryption) with a
single server-held master key, following the exact same env-var secret
pattern already used for DISCOVERY_SECRET/INBOX_SECRET in app.py: read from
os.environ, hard-fail if unset rather than silently operating insecurely.
A real production deployment should eventually move this key into Google
Cloud Secret Manager/KMS for rotation -- there's no existing GCP secret-
management integration in this codebase to build on yet, so that's an
intentional follow-up, not done here.
"""
import os
from cryptography.fernet import Fernet, InvalidToken

_fernet = None


def _get_fernet():
    global _fernet
    if _fernet is not None:
        return _fernet
    key = os.environ.get("VAULT_MASTER_KEY")
    if not key:
        raise RuntimeError(
            "VAULT_MASTER_KEY is not configured on the server. Generate one "
            "with: python -c \"from cryptography.fernet import Fernet; "
            "print(Fernet.generate_key().decode())\" and set it as an "
            "environment variable -- this refuses to run rather than "
            "silently leaving credentials unencrypted."
        )
    _fernet = Fernet(key.encode() if isinstance(key, str) else key)
    return _fernet


def encrypt_value(plaintext):
    """Empty/missing values pass through untouched -- nothing to protect,
    and encrypting "" would produce a non-empty ciphertext that then reads
    as "this field has a value" everywhere else in the app that checks
    truthiness."""
    if not plaintext:
        return plaintext
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_value(ciphertext):
    if not ciphertext:
        return ciphertext
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken:
        # Confirmed real, expected case: a value saved before this feature
        # existed (still plaintext) or under a since-rotated key. Returning
        # it as-is rather than raising means an old plaintext password
        # still round-trips and works instead of breaking outright --
        # it'll get re-encrypted correctly on the next save.
        return ciphertext


def encrypt_fields(fields):
    """fields: {name: plaintext_or_None}. Returns the same shape with each
    present value encrypted."""
    return {k: encrypt_value(v) for k, v in (fields or {}).items()}


def decrypt_fields(fields):
    return {k: decrypt_value(v) for k, v in (fields or {}).items()}
