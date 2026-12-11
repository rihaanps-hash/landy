"""Sentinel-2 level-2A queries, quality filtering and composites."""

from __future__ import annotations

from datetime import date
from typing import Any

from .cloud_mask import apply_cloud_mask, clear_mask, MASK_DESCRIPTION
from .config import settings
from .dates import iso, month_start, next_month_start, SENTINEL_START
from .ee_utils import safe_number
from .errors import DataUnavailableError
from .indices import (
    ANOMALY_VIS,
    EVI_VIS,
    NDVI_VIS,
    TRUE_COLOR_VIS,
    evi,
    ndvi,
)  # index definitions are kept in indices.py
from .geo import analysis_scale

COLLECTION = "COPERNICUS/S2_SR_HARMONIZED"


def _with_quality(ee: Any, image: Any, geometry: Any, scale: int) -> Any:
    """Add NDVI, EVI and a per-image usable-pixel fraction."""
    ndvi_band = ndvi(image)
    evi_band = evi(image)
    clear = clear_mask(ee, image)
    plausible = (
        ndvi_band.gte(-1)
        .And(ndvi_band.lte(1))
        .And(evi_band.gte(-1))
        .And(evi_band.lte(1))
        .And(clear)
    ).rename("valid")

    fraction = (
        plausible.reduceRegion(
            reducer=ee.Reducer.mean(), geometry=geometry, scale=scale, maxPixels=10_000_000
        )
        .get("valid")
    )
    return image.addBands([ndvi_band, evi_band, plausible]).set(
        {"valid_fraction": fraction, "source_cloudy_pixel_percentage": image.get("CLOUDY_PIXEL_PERCENTAGE")}
    )


def filtered_collection(
    ee: Any,
    geometry: Any,
    start: date,
    end: date,
    scale: int,
    min_valid_fraction: float | None = None,
) -> Any:
    """Cloud-filtered Sentinel-2 images for an area and date window."""
    threshold = settings.min_valid_fraction if min_valid_fraction is None else min_valid_fraction
    # ee.Date objects already carry their own calendar type; plain dates need ISO strings.
    start_value = start if isinstance(start, str) or hasattr(start, "format") else iso(start)
    end_value = end if isinstance(end, str) or hasattr(end, "format") else iso(end)
    collection = (
        ee.ImageCollection(COLLECTION)
        .filterDate(start_value, end_value)
        .filterBounds(geometry)
        .map(lambda image: _with_quality(ee, image, geometry, scale))
        .filter(ee.Filter.gte("valid_fraction", threshold))
    )
    return collection


def monthly_series(
    ee: Any, geometry_dict: dict, months: list[tuple[int, int]], scale: int
) -> list[dict]:
    """Monthly median NDVI/EVI and quality metrics, retrieved in one EE call."""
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
        start = ee.Date(info.get("start"))
        end = ee.Date(info.get("end"))
        collection = filtered_collection(ee, geometry, start, end, scale)
        count = collection.size()
        # An empty collection produces a median image with no bands, which makes
        # the NDVI/EVI selection below fail for cloudy or otherwise sparse
        # months. Choosing between the real median and a fully masked two-band
        # placeholder avoids select() on a bandless image.
        empty_indices = (
            ee.Image.constant([0, 0])
            .rename(["NDVI", "EVI"])
            .updateMask(ee.Image.constant(0))
        )
        median = ee.Image(
            ee.Algorithms.If(count.gt(0), collection.median(), empty_indices)
        )
        stats = median.select(["NDVI", "EVI"]).reduceRegion(
            reducer=ee.Reducer.mean(), geometry=geometry, scale=scale, maxPixels=10_000_000
        )
        return ee.Feature(
            None,
            {
                "year": info.get("year"),
                "month": info.get("month"),
                "label": info.get("label"),
                "observations": count,
                "ndvi": stats.get("NDVI"),
                "evi": stats.get("EVI"),
                "valid_fraction": collection.aggregate_mean("valid_fraction"),
                "cloudy_pixel_percentage": collection.aggregate_mean(
                    "source_cloudy_pixel_percentage"
                ),
            },
        )

    feature_collection = ee.FeatureCollection(ee.List(records).map(build_record))
    response = feature_collection.getInfo()
    rows: list[dict] = []
    for feature in response.get("features", []):
        properties = feature.get("properties", {})
        rows.append(
            {
                "year": int(properties.get("year")),
                "month": int(properties.get("month")),
                "label": str(properties.get("label")),
                "observations": int(properties.get("observations") or 0),
                "ndvi": safe_number(properties.get("ndvi")),
                "evi": safe_number(properties.get("evi")),
                "valid_fraction": safe_number(properties.get("valid_fraction")),
                "cloudy_pixel_percentage": safe_number(
                    properties.get("cloudy_pixel_percentage")
                ),
            }
        )
    return rows


def latest_usable_image(
    ee: Any, geometry_dict: dict, start: date, end: date, scale: int
) -> dict | None:
    """Date and quality of the newest image that survived the mask."""
    geometry = ee.Geometry(geometry_dict)
    collection = filtered_collection(ee, geometry, start, end, scale)
    if not collection.size().getInfo():
        return None
    image = ee.Image(collection.sort("system:time_start", False).first())
    return {
        "date": image.date().format("YYYY-MM-dd").getInfo(),
        "cloudy_pixel_percentage": safe_number(
            image.get("source_cloudy_pixel_percentage").getInfo()
        ),
        "valid_fraction": safe_number(image.get("valid_fraction").getInfo()),
    }


def composite_images(
    ee: Any, geometry_dict: dict, start: date, end: date, scale: int
) -> dict:
    """Median composites for the selected period, plus an anomaly layer."""
    geometry = ee.Geometry(geometry_dict)
    collection = filtered_collection(ee, geometry, start, end, scale)
    if not collection.size().getInfo():
        raise DataUnavailableError(
            "No Sentinel-2 observation in this date range had enough clear pixels over the "
            "selected area. Widen the date range or choose a smaller area."
        )
    median = collection.median()
    return {
        "true_color": (median.select(["B4", "B3", "B2"]), TRUE_COLOR_VIS),
        "ndvi": (median.select("NDVI"), NDVI_VIS),
        "evi": (median.select("EVI"), EVI_VIS),
        "anomaly": (None, ANOMALY_VIS),
        "collection": collection,
        "geometry": geometry,
    }


def anomaly_image(
    ee: Any,
    geometry_dict: dict,
    start: date,
    end: date,
    target_months: list[int],
    scale: int,
) -> tuple[Any | None, str]:
    """Pixel-wise NDVI difference from the same-season historical median.

    Returns ``(image, note)``. No image is returned when there is no usable
    history, because an anomaly needs a real baseline.
    """
    geometry = ee.Geometry(geometry_dict)
    current = filtered_collection(ee, geometry, start, end, scale).median().select("NDVI")

    history = filtered_collection(ee, geometry, SENTINEL_START, start, scale)
    month_filter = ee.Filter.calendarRange(target_months[0], target_months[0], "month")
    for month in target_months[1:]:
        month_filter = month_filter.Or(ee.Filter.calendarRange(month, month, "month"))
    history = history.filter(month_filter)

    history_count = history.size().getInfo()
    if not history_count:
        return None, (
            "No clear same-season observations before the selected period, so no anomaly map "
            "could be calculated."
        )

    mean = history.select("NDVI").reduce(ee.Reducer.mean())
    stddev = history.select("NDVI").reduce(ee.Reducer.stdDev())
    floor = 0.02
    anomaly = (
        current.subtract(mean)
        .divide(stddev.max(floor))
        .rename("NDVI_anomaly")
        .updateMask(stddev.gte(floor))
    )
    note = (
        f"Baseline: {history_count} clear same-season Sentinel-2 images from "
        f"{SENTINEL_START.year} to {start.year - 1}. Pixels with a historical standard "
        f"deviation below {floor} are hidden."
    )
    return anomaly, note


def build_map_layers(
    ee: Any,
    geometry_dict: dict,
    start: date,
    end: date,
    target_months: list[int],
    scale: int,
    include_anomaly: bool = True,
) -> tuple[dict, dict]:
    """Build all map layers; return tile URL metadata and quality notes."""
    from .ee_utils import map_url

    composites = composite_images(ee, geometry_dict, start, end, scale)
    collection = composites.pop("collection")
    geometry = composites.pop("geometry")

    layers: dict[str, dict] = {}
    layer_errors: dict[str, str] = {}
    for name, (image, vis) in composites.items():
        if image is None:
            continue
        try:
            layers[name] = {
                "url": map_url(image, vis),
                "attribution": "Sentinel-2 L2A imagery: Copernicus / ESA, via Google Earth Engine",
            }
        except Exception as exc:
            layer_errors[name] = f"Could not render the {name} layer: {exc}"

    anomaly_note = (
        "The anomaly layer is skipped for large areas to keep the request inside the "
        "serverless time limit. Analyse a parcel for a full historical anomaly baseline."
    )
    if include_anomaly:
        anomaly, anomaly_note = anomaly_image(
            ee, geometry_dict, start, end, target_months, scale
        )
        if anomaly is not None:
            try:
                layers["anomaly"] = {
                    "url": map_url(anomaly, ANOMALY_VIS),
                    "attribution": "Derived from Sentinel-2 L2A NDVI (Copernicus / ESA), via Google Earth Engine",
                }
            except Exception as exc:
                layer_errors["anomaly"] = f"Could not render the anomaly layer: {exc}"

    latest = latest_usable_image(ee, geometry_dict, start, end, scale)
    quality = {
        "latest_usable_image": latest,
        "usable_image_count": int(collection.size().getInfo()),
        "min_valid_fraction": settings.min_valid_fraction,
        "mask": MASK_DESCRIPTION,
        "anomaly_baseline_note": anomaly_note,
        "layer_errors": layer_errors,
        "image_label": "Latest available clear observation (not real-time imagery)",
    }
    return layers, quality
