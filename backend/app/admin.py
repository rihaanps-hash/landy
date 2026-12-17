"""Optional admin key for requests that change stored data.

When LANDY_ADMIN_KEY is unset, nothing changes. When it is set, visitors can
still look around and run analyses, but creating, editing and deleting records
needs the key.
"""

from __future__ import annotations

import hmac

HEADER = "x-landy-admin-key"

SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
# POST routes that visitors need: running an analysis and opening a shared report.
OPEN_POSTS = frozenset({"/api/analyze", "/api/reports/resolve"})


def key_matches(supplied: str, expected: str) -> bool:
    return bool(expected) and hmac.compare_digest(
        supplied.encode("utf-8"), expected.encode("utf-8")
    )


def is_allowed(method: str, path: str, supplied: str, expected: str) -> bool:
    if not expected or method in SAFE_METHODS:
        return True
    if method == "POST" and path in OPEN_POSTS:
        return True
    return key_matches(supplied, expected)
