"""ERA5-Land regional temperature and modelled soil moisture."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from .ee_utils import safe_number

COLLECTION = "ECMWF/ERA5_LAND/DAILY_AGGR"


def summary(ee: Any, geometry_dict: dict, start: date, end: date) -> dict:
    geometry = ee.Geometry(geometry_dict)
    collection = ee.ImageCollection(COLLECTION).filterDate(
        start.isoformat(), (end + timedelta(days=1)).isoformat()
    )
    count = int(collection.size().getInfo())
    if not count:
        return {
            "available": False,
            "note": "ERA5-Land returned no daily records for the selected period.",
        }

    temperature = collection.select("temperature_2m").mean().subtract(273.15)
    moisture = collection.select("volumetric_soil_water_layer_1").mean()
    stats = (
        temperature.addBands(moisture)
        .reduceRegion(
            reducer=ee.Reducer.mean(),
            geometry=geometry,
            scale=11_000,
            maxPixels=10_000_000,
        )
        .getInfo()
    )
    return {
        "available": True,
        "temperature_c": safe_number(stats.get("temperature_2m")),
        "soil_moisture": safe_number(stats.get("volumetric_soil_water_layer_1")),
        "days": count,
        "note": (
            "ERA5-Land reanalysis at roughly 11 km. Regional temperature and modelled "
            "soil moisture, not a parcel measurement."
        ),
    }
