"""Orchestration: turn a selected area into measured evidence and an experimental signal."""

from __future__ import annotations

from typing import Any

from . import anomaly, rainfall, sentinel
from .config import settings
from .dates import (
    clamp_range,
    compare_months,
    is_partial_month,
    iso,
    month_start,
    months_in_range,
    parse_iso_date,
)
from .ee_client import initialize
from .errors import DataUnavailableError, LandyError
from .geo import analysis_scale, approximate_area_ha, centroid_latlon, validate_geometry

DATA_SOURCES = [
    {
        "name": "Sentinel-2 L2A surface reflectance (harmonized)",
        "collection": "COPERNICUS/S2_SR_HARMONIZED",
        "url": "https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_S2_SR_HARMONIZED",
        "detail": "Cloud-masked 10 m reflectance; NDVI and EVI; 2017 onward.",
    },
    {
        "name": "CHIRPS v3 daily rainfall",
        "collection": "UCSB-CHC/CHIRPS/V3/DAILY_SAT",
        "url": "https://developers.google.com/earth-engine/datasets/catalog/UCSB-CHC_CHIRPS_V3_DAILY_SAT",
        "detail": "About 5.6 km resolution; regional rainfall context only.",
    },
    {
        "name": "FAO GAUL 2025 level 1",
        "collection": "FAO/GAUL_SIMPLIFIED_500m/2025/level1",
        "url": "https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_SIMPLIFIED_500m_2025_level1",
        "detail": "Simplified 500 m state boundaries; not property boundaries.",
    },
    {
        "name": "FAO GAUL 2025 level 2",
        "collection": "FAO/GAUL_SIMPLIFIED_500m/2025/level2",
        "url": "https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_SIMPLIFIED_500m_2025_level2",
        "detail": "Simplified 500 m district boundaries; not property boundaries.",
    },
    {
        "name": "UNCCD SDG 15.3.1 guidance",
        "collection": None,
        "url": "https://www.unccd.int/resources/unccd-library/good-practice-guidance-sustainable-development-goal-sdg-indicator-1531",
        "detail": "Methodological context; this prototype does not implement a confirmed SDG assessment.",
    },
]

HUMAN_REVIEW_NOTE = (
    "This prototype cannot confirm land degradation. A field check and local knowledge are "
    "needed before making any decision."
)


def _combine_records(
    satellite: list[dict], rains: list[dict], months: list[tuple[int, int]], end
) -> list[dict]:
    sat_by_label = {row["label"]: row for row in satellite}
    rain_by_label = {row["label"]: row for row in rains}
    rows: list[dict] = []
    for year, month in months:
        label = f"{year}-{month:02d}"
        sat = sat_by_label.get(label, {})
        rain = rain_by_label.get(label, {})
        rows.append(
            {
                "year": year,
                "month": month,
                "label": label,
                "is_current": False,
                "ndvi": sat.get("ndvi"),
                "evi": sat.get("evi"),
                "observations": sat.get("observations", 0),
                "valid_fraction": sat.get("valid_fraction"),
                "cloudy_pixel_percentage": sat.get("cloudy_pixel_percentage"),
                "rainfall_mm": rain.get("rainfall_mm"),
                "rainfall_days": rain.get("days_with_data", 0),
                "partial_month": is_partial_month(year, month, end),
            }
        )
    return rows


def _explanation(rows: list[dict], signal: dict) -> str:
    current = [row for row in rows if row["is_current"]]
    usable = [row for row in current if row.get("observations", 0) > 0 and row.get("ndvi") is not None]
    if not usable:
        return (
            "No clear Sentinel-2 observation was available in the selected period, so no "
            "measured vegetation trend can be described."
        )
    latest = usable[-1]
    baseline = [
        row["ndvi"]
        for row in rows
        if row["month"] == latest["month"]
        and not row["is_current"]
        and row.get("ndvi") is not None
    ]
    parts: list[str] = []
    if baseline and latest.get("ndvi") is not None:
        mean = sum(baseline) / len(baseline)
        difference = float(latest["ndvi"]) - mean
        percent = (difference / mean * 100) if mean else 0.0
        parts.append(
            f"In {latest['label']}, NDVI was {latest['ndvi']:.3f}, {difference:+.3f} "
            f"({percent:+.1f}%) against the same-month average of {mean:.3f} from earlier years."
        )
    if latest.get("rainfall_mm") is not None:
        rain_baseline = [
            row["rainfall_mm"]
            for row in rows
            if row["month"] == latest["month"]
            and not row["is_current"]
            and row.get("rainfall_mm") is not None
        ]
        if rain_baseline:
            rain_mean = sum(rain_baseline) / len(rain_baseline)
            rain_percent = (
                (float(latest["rainfall_mm"]) - rain_mean) / rain_mean * 100
                if rain_mean
                else 0.0
            )
            parts.append(
                f"CHIRPS rainfall that month was {latest['rainfall_mm']:.1f} mm, "
                f"{rain_percent:+.1f}% against the same-month average of {rain_mean:.1f} mm."
            )
    parts.append(
        f"The period contained {sum(row['observations'] for row in current)} clear "
        "Sentinel-2 observations after cloud and shadow masking."
    )
    if signal.get("level") == "insufficient":
        parts.append(signal.get("explanation", ""))
    else:
        parts.append(
            f"The experimental signal is {signal['label']}: {signal.get('explanation', '')}"
        )
    parts.append("This shows an unusual pattern, not a cause or a confirmed diagnosis.")
    return " ".join(part for part in parts if part)


def run_analysis(geometry: Any, start_value: str, end_value: str, area_name: str = "") -> dict:
    ee = initialize()
    geometry = validate_geometry(geometry)
    try:
        requested_start = parse_iso_date(start_value)
        requested_end = parse_iso_date(end_value)
    except ValueError as exc:
        raise LandyError(str(exc)) from exc
    start, end, notes = clamp_range(requested_start, requested_end)

    area_ha = approximate_area_ha(geometry)
    scale = analysis_scale(area_ha)
    lon, lat = centroid_latlon(geometry)
    target_months = months_in_range(start, end)
    all_months = [
        (year, month)
        for year, month in compare_months(start, end)
        if (year, month) <= (end.year, end.month)
    ]

    satellite_rows = sentinel.monthly_series(ee, geometry, all_months, scale)
    band, available_bands = rainfall.discover_band(ee)
    rain_rows = rainfall.monthly_series(ee, geometry, all_months, band)
    rows = _combine_records(satellite_rows, rain_rows, all_months, end)
    for row in rows:
        row["is_current"] = (start.year, start.month) <= (row["year"], row["month"]) <= (
            end.year,
            end.month,
        )

    layers, quality = sentinel.build_map_layers(
        ee, geometry, start, end, target_months, scale
    )
    enriched = anomaly.add_relative_features(
        rows, settings.ndvi_stddev_floor, settings.rainfall_stddev_floor
    )
    signal = anomaly.evaluate(enriched)

    current = [row for row in enriched if row["is_current"]]
    clear_current = [row for row in current if row.get("observations", 0) > 0]
    if not clear_current:
        notes.append(
            "No monthly window in the selected range met the usable-observation threshold. "
            "No vegetation conclusion is drawn."
        )
    if any(row["partial_month"] for row in current):
        notes.append(
            "One or more selected months are incomplete for the chosen end date; monthly "
            "totals and medians for those months are partial."
        )
    if len({row["year"] for row in enriched if not row["is_current"]}) < settings.min_years_history:
        notes.append(
            f"Fewer than {settings.min_years_history} earlier years of history are available, "
            "so same-season comparisons are tentative."
        )

    explanation = _explanation(enriched, signal)
    measured = {
        "records": enriched,
        "season_months": target_months,
        "clear_observation_count": sum(row["observations"] for row in clear_current),
        "latest_observation": quality["latest_usable_image"],
        "data_quality": quality,
        "rainfall_band": band,
        "rainfall_available_bands": available_bands,
    }
    experimental = {
        **signal,
        "evidence": [
            {
                "label": "Latest NDVI vs same-month history",
                "value": next(
                    (row.get("ndvi_z") for row in reversed(current) if row.get("ndvi_z") is not None),
                    None,
                ),
                "unit": "standard deviations",
            },
            {
                "label": "Latest NDVI change per year (same-month trend)",
                "value": next(
                    (
                        row.get("trend_slope")
                        for row in reversed(current)
                        if row.get("trend_slope") is not None
                    ),
                    None,
                ),
                "unit": "NDVI / year",
            },
            {
                "label": "Latest rainfall anomaly",
                "value": next(
                    (
                        row.get("rainfall_z")
                        for row in reversed(current)
                        if row.get("rainfall_z") is not None
                    ),
                    None,
                ),
                "unit": "standard deviations",
            },
            {
                "label": "Usable observation fraction (quality feature)",
                "value": next(
                    (
                        row.get("valid_fraction")
                        for row in reversed(current)
                        if row.get("valid_fraction") is not None
                    ),
                    None,
                ),
                "unit": "fraction of pixels",
            },
        ],
        "validation": (
            "No local reference labels are available, so this model has not been validated "
            "for Telangana. It is an unvalidated anomaly signal only."
        ),
    }

    return {
        "area": {
            "name": area_name or "Selected area",
            "geometry": geometry,
            "area_ha": area_ha,
            "centroid": {"lat": lat, "lon": lon},
            "sampling_scale_m": scale,
        },
        "range": {
            "requested": {"start": iso(requested_start), "end": iso(requested_end)},
            "effective": {"start": iso(start), "end": iso(end)},
            "notes": notes,
        },
        "map_layers": layers,
        "measured": measured,
        "experimental": experimental,
        "explanation": explanation,
        "human_review_note": HUMAN_REVIEW_NOTE,
        "data_sources": DATA_SOURCES,
        "generated_at": None,  # filled by the endpoint so the UI can show retrieval time
    }
