"""Dynamic World 10 m land-cover composition and period-to-period change."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from .ee_utils import safe_number

COLLECTION = "GOOGLE/DYNAMICWORLD/V1"

# Dynamic World probability band -> display class.
BANDS: dict[str, str] = {
    "water": "Water",
    "trees": "Trees",
    "grass": "Grass",
    "flooded_vegetation": "Flooded vegetation",
    "crops": "Cropland",
    "shrub_and_scrub": "Shrub and scrub",
    "built": "Built area",
    "bare": "Bare ground",
    "snow_and_ice": "Snow and ice",
}


def _fractions(
    ee: Any, geometry: Any, start: date, end: date, scale: int = 10
) -> tuple[dict[str, float], int]:
    collection = (
        ee.ImageCollection(COLLECTION)
        .filterDate(start.isoformat(), (end + timedelta(days=1)).isoformat())
        .filterBounds(geometry)
        .select(list(BANDS))
    )
    count = int(collection.size().getInfo())
    if not count:
        return {}, 0
    stats = collection.mean().reduceRegion(
        reducer=ee.Reducer.mean(), geometry=geometry, scale=scale, maxPixels=100_000_000
    ).getInfo()
    raw = {name: safe_number(stats.get(band)) for band, name in BANDS.items()}
    total = sum(value for value in raw.values() if value is not None) or 1.0
    return {name: (value or 0.0) / total for name, value in raw.items()}, count


def composition(
    ee: Any,
    geometry_dict: dict,
    start: date,
    end: date,
    area_ha: float,
    scale: int = 10,
    compare_before: bool = True,
) -> dict:
    geometry = ee.Geometry(geometry_dict)
    after, after_count = _fractions(ee, geometry, start, end, scale)
    if not after:
        return {
            "available": False,
            "note": "Dynamic World returned no images for the selected period.",
        }

    if compare_before:
        before_end = start - timedelta(days=1)
        before_start = before_end - timedelta(days=365)
        before, before_count = _fractions(ee, geometry, before_start, before_end, scale)
    else:
        before_end = start
        before_start = start
        before, before_count = {}, 0

    classes = [
        {
            "code": index,
            "name": name,
            "fraction": round(fraction, 4),
            "area_ha": round(area_ha * fraction, 2),
            "probability_mean": None,
        }
        for index, (name, fraction) in enumerate(
            sorted(after.items(), key=lambda item: item[1], reverse=True)
        )
    ]

    change = []
    if before:
        for name in BANDS.values():
            delta = after.get(name, 0.0) - before.get(name, 0.0)
            if abs(delta) >= 0.005:
                change.append(
                    {
                        "class_name": name,
                        "from_fraction": round(before.get(name, 0.0), 4),
                        "to_fraction": round(after.get(name, 0.0), 4),
                        "delta": round(delta, 4),
                        "area_ha": round(area_ha * delta, 2),
                    }
                )
        change.sort(key=lambda item: abs(item["delta"]), reverse=True)

    return {
        "available": True,
        "classes": classes,
        "change": change,
        "period": (
            f"{before_start.isoformat()} → {end.isoformat()}" if before else f"{start.isoformat()} → {end.isoformat()}"
        ),
        "before_observations": before_count,
        "after_observations": after_count,
        "note": (
            "Dynamic World class probability averaged over each period. Composition changes "
            "are signals for investigation, not a confirmed change in land use or ownership."
            if compare_before
            else "Dynamic World class probability averaged over the selected period at a coarse "
            "scale. The one-year comparison is skipped for whole-state scans to stay within the "
            "serverless time limit."
        ),
    }
