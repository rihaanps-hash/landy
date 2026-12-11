"""NASA FIRMS VIIRS active-fire detections near a parcel."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from .ee_utils import safe_number

COLLECTION = "FIRMS"


def detections(
    ee: Any, geometry_dict: dict, start: date, end: date, buffer_m: int = 5000
) -> dict:
    geometry = ee.Geometry(geometry_dict).buffer(buffer_m)
    collection = (
        ee.ImageCollection(COLLECTION)
        .filterDate(start.isoformat(), (end + timedelta(days=1)).isoformat())
        .filterBounds(geometry)
    )
    count = int(collection.size().getInfo())
    if not count:
        return {
            "available": True,
            "count": 0,
            "latest_date": None,
            "buffer_km": buffer_m / 1000,
            "note": (
                "No VIIRS active-fire detection near the parcel in this period. Absence of a "
                "detection is not proof that no fire occurred."
            ),
        }

    latest_image = ee.Image(collection.sort("system:time_start", False).first())
    latest_date = latest_image.date().format("YYYY-MM-dd").getInfo()
    confidence = None
    for band in ("confidence", "CONFIDENCE"):
        try:
            value = latest_image.get(band)
            if value is not None:
                confidence = safe_number(value.getInfo())
                break
        except Exception:
            continue

    return {
        "available": True,
        "count": count,
        "latest_date": str(latest_date),
        "confidence": confidence,
        "buffer_km": buffer_m / 1000,
        "note": (
            f"VIIRS thermal detections within {buffer_m / 1000:.0f} km. A detection is a "
            "thermal anomaly and is not proof of an illegal burn."
        ),
    }
