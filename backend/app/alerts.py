"""Optional Global Nature Watch disturbance-alert comparison layer.

No asset id is assumed. When ``GNW_ALERTS_ASSET`` is not configured the section
reports that clearly instead of substituting another alert dataset.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from .config import settings


def summary(ee: Any, geometry_dict: dict, start: date, end: date) -> dict:
    asset = settings.gnw_alerts_asset
    if not asset:
        return {
            "available": False,
            "configured": False,
            "source": "Global Nature Watch (optional)",
            "count": 0,
            "items": [],
            "note": (
                "Not configured. Set GNW_ALERTS_ASSET in the backend environment to compare "
                "this optional alert layer. No other dataset is substituted."
            ),
        }

    geometry = ee.Geometry(geometry_dict)
    try:
        collection = (
            ee.ImageCollection(asset)
            .filterDate(start.isoformat(), (end + timedelta(days=1)).isoformat())
            .filterBounds(geometry)
        )
        count = int(collection.size().getInfo())
    except Exception:
        try:
            collection = ee.FeatureCollection(asset).filterBounds(geometry)
            count = int(collection.size().getInfo())
        except Exception as exc:
            return {
                "available": False,
                "configured": True,
                "source": "Global Nature Watch (optional)",
                "count": 0,
                "items": [],
                "note": f"Configured asset could not be read ({type(exc).__name__}).",
            }

    return {
        "available": True,
        "configured": True,
        "source": "Global Nature Watch (optional comparison)",
        "count": count,
        "items": [],
        "note": (
            "Optional comparison alert count. These alerts are signals for investigation, "
            "not proof of illegal activity."
        ),
    }
