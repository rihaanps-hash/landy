"""Supabase token verification for LANDY.

The frontend signs in with Supabase anonymous sign-in and sends the access
token as ``Authorization: Bearer <token>``. This module verifies that token and
returns the user id (``sub``).

Modes:
- HS256 shared secret (``SUPABASE_JWT_SECRET``) — used by this project.
- JWKS (``SUPABASE_URL``) — supported for asymmetric signing keys.
- Local mode (no Supabase auth configured) — returns a stable local user id so
  local development and tests work without a Supabase project.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
import urllib.request
from dataclasses import dataclass
from typing import Any

from .config import settings
from .errors import LandyError


class AuthError(LandyError):
    status_code = 401
    code = "auth_required"


_JWKS_CACHE: dict[str, Any] = {"keys": None, "fetched_at": 0.0}
_JWKS_TTL_SECONDS = 600


def _b64url_decode(data: str) -> bytes:
    padded = data + "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(padded)


def _decode_jwt_parts(token: str) -> tuple[dict, dict, bytes, bytes]:
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
    except ValueError as exc:
        raise AuthError("Sign-in token was not in the expected format.") from exc
    try:
        header = json.loads(_b64url_decode(header_b64))
        payload = json.loads(_b64url_decode(payload_b64))
        signature = _b64url_decode(sig_b64)
    except Exception as exc:
        raise AuthError("Sign-in token could not be read.") from exc
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    return header, payload, signature, signing_input


def _verify_hs256(signing_input: bytes, signature: bytes, secret: str) -> bool:
    expected = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return hmac.compare_digest(expected, signature)


def _jwks_keys() -> list[dict]:
    now = time.time()
    cached = _JWKS_CACHE.get("keys")
    if cached and now - float(_JWKS_CACHE.get("fetched_at") or 0) < _JWKS_TTL_SECONDS:
        return cached  # type: ignore[return-value]
    url = settings.supabase_jwks_url
    if not url:
        return []
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as response:  # nosec - configured Supabase URL
        payload = json.loads(response.read().decode("utf-8"))
    keys = payload.get("keys") or []
    _JWKS_CACHE["keys"] = keys
    _JWKS_CACHE["fetched_at"] = now
    return keys


def _verify_with_jwks(header: dict, signing_input: bytes, signature: bytes) -> bool:
    # Minimal RS256/ES256 verification via cryptography if available.
    try:
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import ec, padding
        from cryptography.hazmat.primitives.asymmetric.rsa import RSAPublicNumbers
    except Exception:
        return False

    kid = header.get("kid")
    alg = header.get("alg")
    for key in _jwks_keys():
        if kid and key.get("kid") != kid:
            continue
        kty = key.get("kty")
        try:
            if alg == "RS256" and kty == "RSA":
                n = int.from_bytes(_b64url_decode(key["n"]), "big")
                e = int.from_bytes(_b64url_decode(key["e"]), "big")
                pub = RSAPublicNumbers(e, n).public_key()
                pub.verify(signature, signing_input, padding.PKCS1v15(), hashes.SHA256())
                return True
            if alg == "ES256" and kty == "EC":
                x = int.from_bytes(_b64url_decode(key["x"]), "big")
                y = int.from_bytes(_b64url_decode(key["y"]), "big")
                pub = ec.EllipticCurvePublicNumbers(x, y, ec.SECP256R1()).public_key()
                pub.verify(signature, signing_input, ec.ECDSA(hashes.SHA256()))
                return True
        except Exception:
            continue
    return False


def _check_claims(payload: dict) -> str:
    sub = payload.get("sub")
    if not isinstance(sub, str) or not sub.strip():
        raise AuthError("Sign-in token is missing a user identity.")

    exp = payload.get("exp")
    if exp is not None:
        try:
            exp_num = float(exp)
        except (TypeError, ValueError) as exc:
            raise AuthError("Sign-in token has an invalid expiry.") from exc
        if time.time() >= exp_num:
            raise AuthError("Your sign-in session expired. Please reload the app.")

    # If SUPABASE_URL is configured, ensure token belongs to this project.
    expected_iss = settings.supabase_issuer
    iss = payload.get("iss")
    if expected_iss and str(iss or "").rstrip("/") != expected_iss.rstrip("/"):
        raise AuthError("Sign-in token is for a different project.")

    aud = payload.get("aud")
    if aud is not None:
        allowed = {"authenticated", "anon"}
        if isinstance(aud, str):
            ok = aud in allowed
        elif isinstance(aud, list):
            ok = any(a in allowed for a in aud)
        else:
            ok = False
        if not ok:
            raise AuthError("Sign-in token is not valid for this app.")

    return sub


@dataclass
class AuthUser:
    id: str
    is_anonymous: bool = True


def verify_bearer_token(token: str) -> AuthUser:
    if not token or not token.strip():
        # Local/dev mode with no auth configured: stable default identity.
        if not settings.auth_configured:
            return AuthUser(id="local-user", is_anonymous=True)
        raise AuthError("Please sign in to use your saved fields.")

    if not settings.auth_configured:
        # Local/dev mode: accept a simple "local:<id>" token so tests can model
        # multiple users without a Supabase project. Any other supplied token is
        # invalid, so bad tokens are rejected here too.
        if token.startswith("local:") and token[6:].strip():
            return AuthUser(id=token[6:].strip(), is_anonymous=True)
        raise AuthError("Sign-in token could not be verified. Please reload the app.")

    header, payload, signature, signing_input = _decode_jwt_parts(token.strip())
    alg = header.get("alg")

    verified = False
    if alg == "HS256" and settings.supabase_jwt_secret:
        verified = _verify_hs256(signing_input, signature, settings.supabase_jwt_secret)
    elif alg in {"RS256", "ES256"} and settings.supabase_url:
        verified = _verify_with_jwks(header, signing_input, signature)

    if not verified:
        raise AuthError("Sign-in token could not be verified. Please reload the app.")

    user_id = _check_claims(payload)
    amr = payload.get("amr") or []
    is_anonymous = any(isinstance(item, dict) and item.get("method") == "anonymous" for item in amr)
    return AuthUser(id=user_id, is_anonymous=is_anonymous)


def get_bearer_token(authorization: str | None) -> str:
    if not authorization:
        return ""
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return ""
    return parts[1].strip()
