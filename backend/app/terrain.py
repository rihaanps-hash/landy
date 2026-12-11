"""SRTM elevation and derived slope context."""

from __future__ import annotations

from typing import Any

from .ee_utils import safe_number

COLLECTION = "USGS/SRTMGL1_003"


def summary(ee: Any, geometry_dict: dict, scale: int = 30) -> dict:
    geometry = ee.Geometry(geometry_dict)
    dem = ee.Image(COLLECTION)
    slope = ee.Terrain.slope(dem)
    stats = (
        dem.addBands(slope)
        .reduceRegion(
            reducer=ee.Reducer.mean(),
            geometry=geometry,
            scale=scale,
            maxPixels=25_000_000,
        )
        .getInfo()
    )
    elevation = safe_number(stats.get("elevation"))
    slope_value = safe_number(stats.get("slope"))
    return {
        "available": elevation is not None,
        "elevation_m": elevation,
        "slope_deg": slope_value,
        "note": (
            "SRTM 30 m elevation and a derived mean slope. Terrain context only; not a "
            "survey-grade measurement."
        ),
    }
