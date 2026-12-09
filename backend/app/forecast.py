"""Open-Meteo short-term forecast.

Open-Meteo's free endpoints are for noncommercial use and require attribution.
A forecast is not an observation and must not be presented as measured weather.
"""

from __future__ import annotations

import json
import urllib.parse
import urllib.request

from .config import settings

BASE_URL = "https://api.open-meteo.com/v1/forecast"


def summary(lat: float, lon: float) -> dict:
    if not settings.open_meteo_enabled:
        return {
            "available": False,
            "source": "Open-Meteo",
            "note": "Open-Meteo is disabled with OPEN_METEO_ENABLED=false.",
        }
    params = urllib.parse.urlencode(
        {
            "latitude": f"{lat:.4f}",
            "longitude": f"{lon:.4f}",
            "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,uv_index,precipitation",
            "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum",
            "forecast_days": 5,
            "timezone": "auto",
        }
    )
    try:
        request = urllib.request.Request(
            f"{BASE_URL}?{params}",
            headers={"Accept": "application/json", "User-Agent": "LANDY-local/0.2"},
        )
        with urllib.request.urlopen(request, timeout=settings.open_meteo_timeout) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except Exception as exc:
        return {
            "available": False,
            "source": "Open-Meteo",
            "note": f"Open-Meteo forecast could not be reached ({type(exc).__name__}).",
        }

    current = payload.get("current") or {}
    daily = payload.get("daily") or {}
    dates = daily.get("time") or []
    daily_rows = []
    for index, day in enumerate(dates):
        def at(key: str):
            values = daily.get(key) or []
            return values[index] if index < len(values) else None

        daily_rows.append(
            {
                "date": day,
                "tmax": at("temperature_2m_max"),
                "tmin": at("temperature_2m_min"),
                "rain_mm": at("precipitation_sum"),
            }
        )

    return {
        "available": True,
        "source": "Open-Meteo",
        "attribution": "Forecast data by Open-Meteo.com (noncommercial use).",
        "current": {
            "temperature_c": current.get("temperature_2m"),
            "humidity_pct": current.get("relative_humidity_2m"),
            "wind_kmh": current.get("wind_speed_10m"),
            "uv_index": current.get("uv_index"),
            "precipitation_mm": current.get("precipitation"),
        },
        "daily": daily_rows,
        "note": (
            "Short-term forecast, not an observation. Open-Meteo free use is subject to its "
            "noncommercial terms and attribution."
        ),
    }
