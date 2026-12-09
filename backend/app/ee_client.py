"""Earth Engine initialisation and status reporting.

Initialisation is lazy: the backend can start with no credentials so the app
can fall back to clearly labelled sample data. Live data is never fabricated.
"""

from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Any

from .config import settings
from .errors import EarthEngineSetupError

_lock = threading.Lock()
_ee: Any = None
_init_error: str | None = None

SETUP_STEPS = [
    "Create or select a Google Cloud project at https://console.cloud.google.com/.",
    "Enable the Earth Engine API for that project.",
    "Register the project for Earth Engine (noncommercial use where eligible).",
    "Either run `earthengine authenticate` locally for ADC, or create a service account key and set EE_SERVICE_ACCOUNT + EE_CREDENTIALS_FILE (or EE_CREDENTIALS_JSON) in the backend secret store.",
    "Set EE_PROJECT_ID in the backend environment, restart, and check /api/status.",
    "Never put a key in the frontend, a commit, a screenshot or chat.",
]


def _credentials_path() -> Path:
    return Path.home() / ".config" / "earthengine" / "credentials"


def _service_account_credentials(ee: Any) -> Any | None:
    """Build credentials from an env JSON blob or a key file, when configured."""
    payload: dict | None = None
    if settings.ee_credentials_json:
        try:
            payload = json.loads(settings.ee_credentials_json)
        except json.JSONDecodeError as exc:
            raise EarthEngineSetupError(
                "EE_CREDENTIALS_JSON is not valid JSON. Store the service-account key exactly "
                "as provided, in the backend secret store only."
            ) from exc
    elif settings.ee_credentials_file:
        path = Path(settings.ee_credentials_file)
        if not path.exists():
            raise EarthEngineSetupError(
                f"EE_CREDENTIALS_FILE points to {path}, which does not exist."
            )
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:
            raise EarthEngineSetupError(
                f"The service-account key at {path} could not be read as JSON."
            ) from exc

    if payload is None:
        return None
    email = payload.get("client_email") or settings.ee_service_account
    if not email:
        raise EarthEngineSetupError(
            "The service-account key has no client_email. Set EE_SERVICE_ACCOUNT as well."
        )
    return ee.ServiceAccountCredentials(email, key_data=json.dumps(payload))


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
            credentials = _service_account_credentials(ee)
            kwargs: dict[str, Any] = {
                "project": settings.ee_project_id,
                "http_transfers": settings.ee_high_volume,
            }
            if credentials is not None:
                kwargs["credentials"] = credentials
            try:
                ee.Initialize(**kwargs)
            except TypeError:
                # Older earthengine-api versions do not know http_transfers.
                kwargs.pop("http_transfers", None)
                ee.Initialize(**kwargs)
        except EarthEngineSetupError:
            raise
        except Exception as exc:  # ee.EEException and auth errors vary by version
            _init_error = (
                f"Earth Engine could not be initialised for project {settings.ee_project_id!r}: {exc}. "
                "Authenticate locally with `earthengine authenticate`, or configure a service "
                "account (EE_SERVICE_ACCOUNT + EE_CREDENTIALS_FILE / EE_CREDENTIALS_JSON), and "
                "enable the Earth Engine API on that Cloud project."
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
        "service_account_configured": bool(
            settings.ee_service_account
            or settings.ee_credentials_file
            or settings.ee_credentials_json
        ),
        "message": "",
        "setup_steps": SETUP_STEPS,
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
    result["message"] = "Earth Engine is configured for this backend."
    result["datasets"] = [
        "COPERNICUS/S2_SR_HARMONIZED",
        "GOOGLE/DYNAMICWORLD/V1",
        "UCSB-CHC/CHIRPS/V3/DAILY_SAT",
        "ECMWF/ERA5_LAND/DAILY_AGGR",
        "UMD/hansen/global_forest_change_2023_v1_11",
        "FIRMS",
        "USGS/SRTMGL1_003",
        "FAO/GAUL_SIMPLIFIED_500m/2025/level1",
        "FAO/GAUL_SIMPLIFIED_500m/2025/level2",
        "SoilGrids (ISRIC REST API)",
        "Open-Meteo (forecast)",
    ]
    return result
