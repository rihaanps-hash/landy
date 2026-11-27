"""CHIRPS v3 rainfall aggregation for regional context."""

from __future__ import annotations

from datetime import date
from typing import Any

from .dates import iso, month_start, next_month_start
from .ee_utils import safe_number
from .errors import DataUnavailableError

COLLECTION = "UCSB-CHC/CHIRPS/V3/DAILY_SAT"
RAINFALL_RESOLUTION_NOTE = (
    "CHIRPS v3 daily rainfall is about 5.6 km per pixel. It is regional context only and "
    "cannot measure rainfall at an individual parcel."
)


def discover_band(ee: Any) -> tuple[str, list[str]]:
    """Read the real band name from Earth Engine instead of assuming one."""
    bands = ee.ImageCollection(COLLECTION).first().bandNames().getInfo() or []
    if not bands:
        raise DataUnavailableError("The CHIRPS collection reported no bands.")
    preferred = [band for band in bands if "precip" in str(band).lower() or str(band).lower() in {"prcp", "rain"}]
    band = str(preferred[0] if preferred else bands[0])
    return band, [str(item) for item in bands]


def monthly_series(
    ee: Any, geometry_dict: dict, months: list[tuple[int, int]], band: str
) -> list[dict]:
    """Monthly rainfall totals (mm) over the selected area, in one EE call."""
    geometry = ee.Geometry(geometry_dict)
    records = [
        {
            "year": year,
            "month": month,
            "label": f"{year}-{month:02d}",
            "start": iso(month_start(year, month)),
            "end": iso(next_month_start(year, month)),
        }
        for year, month in months
    ]
    if not records:
        return []

    def build_record(record: Any) -> Any:
        info = ee.Dictionary(record)
        collection = ee.ImageCollection(COLLECTION).filterDate(
            ee.Date(info.get("start")), ee.Date(info.get("end"))
        )
        total = collection.select([band]).sum()
        value = total.reduceRegion(
            reducer=ee.Reducer.mean(), geometry=geometry, scale=5600, maxPixels=1_000_000
        ).get(band)
        return ee.Feature(
            None,
            {
                "year": info.get("year"),
                "month": info.get("month"),
                "label": info.get("label"),
                "days": collection.size(),
                "rainfall_mm": value,
            },
        )

    response = ee.FeatureCollection(ee.List(records).map(build_record)).getInfo()
    rows: list[dict] = []
    for feature in response.get("features", []):
        properties = feature.get("properties", {})
        rows.append(
            {
                "year": int(properties.get("year")),
                "month": int(properties.get("month")),
                "label": str(properties.get("label")),
                "days_with_data": int(properties.get("days") or 0),
                "rainfall_mm": safe_number(properties.get("rainfall_mm")),
            }
        )
    return rows
