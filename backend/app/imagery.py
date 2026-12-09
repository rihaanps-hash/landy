"""Available Sentinel-2 observations and before/after comparison imagery."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from . import sentinel
from .ee_utils import map_url, safe_number
from .indices import TRUE_COLOR_VIS

TRUE_COLOR_BANDS = ["B4", "B3", "B2"]


def observations(
    ee: Any, geometry_dict: dict, start: date, end: date, scale: int, limit: int = 30
) -> list[dict]:
    """Every clear Sentinel-2 image that passed the cloud/quality mask."""
    geometry = ee.Geometry(geometry_dict)
    collection = sentinel.filtered_collection(ee, geometry, start, end + timedelta(days=1), scale)

    def to_feature(image: Any) -> Any:
        return ee.Feature(
            None,
            {
                "date": image.date().format("YYYY-MM-dd"),
                "cloud": image.get("source_cloudy_pixel_percentage"),
                "valid_fraction": image.get("valid_fraction"),
            },
        )

    response = ee.FeatureCollection(collection.map(to_feature)).getInfo()
    rows = []
    for feature in response.get("features", []):
        properties = feature.get("properties", {})
        value = properties.get("date")
        if not value:
            continue
        rows.append(
            {
                "date": str(value),
                "cloudy_pixel_percentage": safe_number(properties.get("cloud")),
                "valid_fraction": safe_number(properties.get("valid_fraction")),
            }
        )
    rows.sort(key=lambda item: item["date"], reverse=True)
    return rows[:limit]


def _composite(ee: Any, geometry: Any, start: date, end: date, scale: int) -> Any | None:
    collection = sentinel.filtered_collection(ee, geometry, start, end, scale)
    if not collection.size().getInfo():
        return None
    return collection.median()


def comparison(
    ee: Any, geometry_dict: dict, start: date, end: date, scale: int
) -> dict:
    """Before/after true-colour composites plus labelled tile and thumbnail URLs.

    ``before`` is the year preceding the selected start date. ``after`` is the
    selected period itself. Thumbnail URLs are signed and expire; a shareable
    report also stores the parcel outline and observation dates.
    """
    geometry = ee.Geometry(geometry_dict)
    before_end = start - timedelta(days=1)
    before_start = before_end - timedelta(days=365)

    before_collection = sentinel.filtered_collection(
        ee, geometry, before_start, before_end + timedelta(days=1), scale
    )
    after_collection = sentinel.filtered_collection(
        ee, geometry, start, end + timedelta(days=1), scale
    )
    before_count = int(before_collection.size().getInfo())
    after_count = int(after_collection.size().getInfo())

    if not before_count or not after_count:
        missing = []
        if not before_count:
            missing.append("before")
        if not after_count:
            missing.append("after")
        return {
            "available": False,
            "before_date": None,
            "after_date": None,
            "before_layer": None,
            "after_layer": None,
            "before_thumbnail": None,
            "after_thumbnail": None,
            "before_observations": before_count,
            "after_observations": after_count,
            "note": (
                "No clear Sentinel-2 composite was available for the "
                + " and ".join(missing)
                + " period, so no before/after image is shown."
            ),
        }

    before_image = before_collection.median()
    after_image = after_collection.median()
    before_latest = sentinel.latest_usable_image(
        ee, geometry_dict, before_start, before_end + timedelta(days=1), scale
    )
    after_latest = sentinel.latest_usable_image(
        ee, geometry_dict, start, end + timedelta(days=1), scale
    )

    def thumbnail(image: Any) -> str | None:
        try:
            return image.select(TRUE_COLOR_BANDS).getThumbURL(
                {
                    "region": geometry_dict,
                    "dimensions": 560,
                    "format": "png",
                    "min": 0,
                    "max": 3000,
                }
            )
        except Exception:
            return None

    def layer(image: Any) -> str | None:
        try:
            return map_url(image.select(TRUE_COLOR_BANDS), TRUE_COLOR_VIS)
        except Exception:
            return None

    return {
        "available": True,
        "before_date": before_latest["date"] if before_latest else None,
        "after_date": after_latest["date"] if after_latest else None,
        "before_layer": layer(before_image),
        "after_layer": layer(after_image),
        "before_thumbnail": thumbnail(before_image),
        "after_thumbnail": thumbnail(after_image),
        "before_observations": before_count,
        "after_observations": after_count,
        "before_period": {"start": before_start.isoformat(), "end": before_end.isoformat()},
        "after_period": {"start": start.isoformat(), "end": end.isoformat()},
        "note": (
            "Cloud-masked true-colour median composites. Imagery dates are the latest clear "
            "observations in each period, not the report date. Signed image links expire; the "
            "parcel outline and dates are stored with the report."
        ),
    }
