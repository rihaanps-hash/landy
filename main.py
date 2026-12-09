"""Vercel entrypoint.

Vercel detects this FastAPI app and runs every request through it. API routes
under /api/* keep priority; the built Vite frontend in ``dist/`` is served from
the CDN at ``/`` with an index.html fallback for client-side navigation.
"""

from __future__ import annotations

from pathlib import Path

from backend.app.main import app

_DIST = Path(__file__).resolve().parent / "dist"
if _DIST.is_dir():
    app.frontend("/", directory=str(_DIST))
