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


class Settings:
    """Read environment variables once at import time."""

    ee_project_id: str = os.getenv("EE_PROJECT_ID", "").strip()
    ee_high_volume: bool = os.getenv("EE_HIGH_VOLUME", "false").strip().lower() in {
        "1",
        "true",
        "yes",
    }

    # Prototype thresholds. These are documented in the UI and are not
    # calibrated validation thresholds.
    min_valid_observations: int = _env_int("MIN_VALID_OBSERVATIONS", 6)
    min_years_history: int = _env_int("MIN_YEARS_HISTORY", 3)
    min_valid_fraction: float = _env_float("MIN_VALID_FRACTION", 0.20)
    ndvi_stddev_floor: float = _env_float("NDVI_STDDEV_FLOOR", 0.02)
    rainfall_stddev_floor: float = _env_float("RAINFALL_STDDEV_FLOOR", 1.0)

    allowed_origins: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "ALLOWED_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173",
        ).split(",")
        if origin.strip()
    ]


settings = Settings()
