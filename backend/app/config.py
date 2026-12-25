"""Local configuration for the LANDY backend.

All secrets stay outside the repository. The frontend never sees an Earth
Engine credential or token; it only calls this local service.
"""

from __future__ import annotations

import os
from pathlib import Path

try:  # optional, installed via requirements.txt
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover - backend can still start for status checks
    load_dotenv = None  # type: ignore[assignment]

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = BACKEND_DIR.parent

for _env_file in (PROJECT_DIR / ".env", BACKEND_DIR / ".env"):
    if load_dotenv and _env_file.exists():
        load_dotenv(_env_file, override=False)


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)).strip())
    except (TypeError, ValueError):
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, str(default)).strip())
    except (TypeError, ValueError):
        return default


def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


class Settings:
    """Read environment variables once at import time."""

    ee_project_id: str = os.getenv("EE_PROJECT_ID", "").strip()
    ee_high_volume: bool = _env_bool("EE_HIGH_VOLUME", False)
    # Service-account credentials for headless/serverless deployments. The JSON
    # must be supplied through the host's secret store, never committed.
    ee_service_account: str = os.getenv("EE_SERVICE_ACCOUNT", "").strip()
    ee_credentials_file: str = os.getenv("EE_CREDENTIALS_FILE", "").strip()
    ee_credentials_json: str = os.getenv("EE_CREDENTIALS_JSON", "").strip()

    # Optional comparison layer. No asset id is assumed; when unset the layer is
    # reported as "not configured" instead of substituting another dataset.
    gnw_alerts_asset: str = os.getenv("GNW_ALERTS_ASSET", "").strip()

    # Open-Meteo is optional and subject to its noncommercial-use terms.
    open_meteo_enabled: bool = _env_bool("OPEN_METEO_ENABLED", True)
    open_meteo_timeout: int = _env_int("OPEN_METEO_TIMEOUT", 12)
    soil_timeout: int = _env_int("SOIL_TIMEOUT", 10)

    # Local, git-ignored storage for parcels, notebooks, photos and reports.
    # Vercel's filesystem is read-only except /tmp, so serverless deployments
    # fall back to a temporary directory. Use external durable storage for
    # data that must survive a cold start or run on more than one instance.
    data_dir: Path = Path(
        os.getenv(
            "LANDY_DATA_DIR",
            "/tmp/landy" if os.getenv("VERCEL") else str(BACKEND_DIR / "data"),
        )
    )
    max_upload_bytes: int = _env_int("MAX_UPLOAD_BYTES", 8_000_000)

    # Supabase / Postgres. When SUPABASE_DB_URL is set, the backend uses
    # Postgres (Supabase transaction pooler, port 6543) instead of local SQLite.
    # SUPABASE_JWT_SECRET is used to verify HS256 access tokens. SUPABASE_URL is
    # used for issuer/JWKS checks and is also safe to expose to the frontend.
    supabase_url: str = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    supabase_anon_key: str = os.getenv("SUPABASE_ANON_KEY", "").strip()
    supabase_db_url: str = os.getenv("SUPABASE_DB_URL", "").strip()
    supabase_jwt_secret: str = os.getenv("SUPABASE_JWT_SECRET", "").strip()

    # When set, creating, editing and deleting records requires this key.
    admin_key: str = os.getenv("LANDY_ADMIN_KEY", "").strip()

    # Prototype thresholds. These are documented in the UI and are not
    # calibrated validation thresholds.
    min_valid_observations: int = _env_int("MIN_VALID_OBSERVATIONS", 6)
    min_years_history: int = _env_int("MIN_YEARS_HISTORY", 3)
    min_valid_fraction: float = _env_float("MIN_VALID_FRACTION", 0.20)
    ndvi_stddev_floor: float = _env_float("NDVI_STDDEV_FLOOR", 0.02)
    rainfall_stddev_floor: float = _env_float("RAINFALL_STDDEV_FLOOR", 1.0)

    # Large areas (districts, the state outline) need a coarser scan so a single
    # serverless request stays inside the host time limit. Parcels keep full detail.
    large_area_threshold_ha: int = _env_int("LARGE_AREA_THRESHOLD_HA", 25_000)
    large_area_scale_m: int = _env_int("LARGE_AREA_SCALE_M", 1_000)
    large_area_history_years: int = _env_int("LARGE_AREA_HISTORY_YEARS", 1)

    # The whole-state outline is much larger than a district and also has to
    # absorb a cold-start Earth Engine initialisation. Use the coarsest scan and
    # skip historical comparison so the request reliably finishes under 60 s.
    state_area_threshold_ha: int = _env_int("STATE_AREA_THRESHOLD_HA", 5_000_000)
    state_scale_m: int = _env_int("STATE_SCALE_M", 2_000)
    state_history_years: int = _env_int("STATE_HISTORY_YEARS", 0)
    state_landcover_scale_m: int = _env_int("STATE_LANDCOVER_SCALE_M", 5_000)

    allowed_origins: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "ALLOWED_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173",
        ).split(",")
        if origin.strip()
    ]

    @property
    def upload_dir(self) -> Path:
        return self.data_dir / "uploads"

    @property
    def db_path(self) -> Path:
        return self.data_dir / "landy.db"

    @property
    def postgres_configured(self) -> bool:
        return bool(self.supabase_db_url)

    @property
    def auth_configured(self) -> bool:
        return bool(self.supabase_jwt_secret or self.supabase_url)

    @property
    def supabase_issuer(self) -> str:
        if not self.supabase_url:
            return ""
        return f"{self.supabase_url}/auth/v1"

    @property
    def supabase_jwks_url(self) -> str:
        if not self.supabase_url:
            return ""
        return f"{self.supabase_url}/auth/v1/.well-known/jwks.json"


settings = Settings()
