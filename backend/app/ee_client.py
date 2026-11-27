"""Earth Engine initialisation and status reporting.

Initialisation is lazy: the backend can start with no credentials so the UI
can explain what is missing. Nothing is ever faked when EE is unavailable.
"""

from __future__ import annotations

import threading
from pathlib import Path
from typing import Any

from .config import settings
from .errors import EarthEngineSetupError

_lock = threading.Lock()
_ee: Any = None
_init_error: str | None = None


def _credentials_path() -> Path:
    return Path.home() / ".config" / "earthengine" / "credentials"


def initialize() -> Any:
    """Return the imported ``ee`` module, initialised with the local project."""
    global _ee, _init_error
    if _ee is not None:
        return _ee
    with _lock:
        if _ee is not None:
            return _ee
        if not settings.ee_project_id:
            _init_error = "EE_PROJECT_ID is not set. Add it to a local .env file (see README.md)."
            raise EarthEngineSetupError(_init_error)
        try:
            import ee  # type: ignore[import-not-found]
        except ImportError as exc:
            _init_error = "The Earth Engine Python library is not installed in this backend environment."
            raise EarthEngineSetupError(
                _init_error + " Install requirements.txt into a local virtual environment."
            ) from exc
        try:
            kwargs = {"project": settings.ee_project_id, "http_transfers": settings.ee_high_volume}
            try:
                ee.Initialize(**kwargs)
            except TypeError:
                # Older earthengine-api versions do not know http_transfers.
                ee.Initialize(project=settings.ee_project_id)
        except Exception as exc:  # ee.EEException and auth errors vary by version
            _init_error = (
                f"Earth Engine could not be initialised for project {settings.ee_project_id!r}: {exc}. "
                "Authenticate locally with `earthengine-cli authenticate` (or "
                "`earthengine-cli authenticate service_account --credentials ...` if you use a "
                "service account) and enable the Earth Engine API on that Cloud project."
            )
            raise EarthEngineSetupError(_init_error) from exc
        _ee = ee
        _init_error = None
        return _ee


def status() -> dict:
    """Report configuration without exposing credentials."""
    result: dict[str, Any] = {
        "configured": False,
        "authenticated": False,
        "project_set": bool(settings.ee_project_id),
        "project_id": settings.ee_project_id or None,
        "credentials_file_present": _credentials_path().exists(),
        "message": "",
        "setup_steps": [
            "Create or choose a Google Cloud project and enable the Earth Engine API.",
            "Run `earthengine-cli authenticate` locally.",
            "Set EE_PROJECT_ID in a local .env file in the project root.",
            "Restart the backend, then open the dashboard.",
        ],
    }
    try:
        initialize()
    except EarthEngineSetupError as exc:
        result["message"] = exc.message
        return result
    except Exception as exc:  # defensive: status should never crash the app
        result["message"] = f"Earth Engine check failed: {exc}"
        return result
    result["configured"] = True
    result["authenticated"] = True
    result["message"] = "Earth Engine is configured for this local backend."
    result["datasets"] = [
        "COPERNICUS/S2_SR_HARMONIZED",
        "UCSB-CHC/CHIRPS/V3/DAILY_SAT",
        "FAO/GAUL_SIMPLIFIED_500m/2025/level1",
        "FAO/GAUL_SIMPLIFIED_500m/2025/level2",
    ]
    return result
