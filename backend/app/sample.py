"""Clearly labelled sample data.

This module is only used when Earth Engine is not configured. Every payload is
tagged ``mode: "sample"`` and carries a visible notice. It exists so the app
stays usable for exploring saved parcels, notebooks, reports and restoration
before real credentials are supplied. It deliberately does not fabricate map
tiles or claim to be live data.
"""

from __future__ import annotations

import math
from datetime import date
from typing import Any

from . import sources
from .confidence import imagery_confidence
from .dates import is_partial_month, month_start, season_months
from .geo import approximate_area_ha, centroid_latlon, validate_geometry

# Stable id so every serverless instance seeds the same sample parcel. Without
# this, a request routed to another instance would not find the parcel.
SAMPLE_PARCEL_ID = "sample-parcel-warangal"

SAMPLE_NOTICE = (
    "Earth Engine is not configured, so this screen shows clearly labelled SAMPLE data. "
    "Configure EE_PROJECT_ID, enable the Earth Engine API and authenticate the backend to "
    "replace it with live satellite and rainfall values."
)

SAMPLE_SIGNAL_NOTE = (
    "Sample experimental signal. On live data this is an unvalidated Isolation Forest outlier "
    "signal, not proof of land degradation or illegal activity."
)

CLASS_NAMES = {
    0: "Water",
    1: "Trees",
    2: "Grass",
    3: "Flooded vegetation",
    4: "Cropland",
    5: "Shrub and scrub",
    6: "Built area",
    7: "Bare ground",
    8: "Snow and ice",
}


# Built-in example parcels. Boundaries are illustrative squares over farming
# areas. ``profile`` holds rough, hand-written sample values for each region;
# Warangal has none and keeps the original sample values.
SAMPLE_PARCELS: list[dict] = [
    {
        "id": SAMPLE_PARCEL_ID,
        "name": "Sample parcel (Warangal)",
        "lon": 79.5940,
        "lat": 17.9720,
        "notes": (
            "Clearly labelled sample parcel created so the app is usable before Earth "
            "Engine setup. Edit or delete it at any time."
        ),
        "profile": None,
    },
    {
        "id": "sample-parcel-ludhiana",
        "name": "Sample parcel (Ludhiana, Punjab)",
        "lon": 75.5200,
        "lat": 30.7500,
        "notes": "Example wheat and paddy area near Jagraon. The boundary is illustrative.",
        "profile": {
            "ndvi": [0.66, 0.74, 0.62, 0.29, 0.22, 0.27, 0.48, 0.71, 0.76, 0.43, 0.28, 0.47],
            "rain": [24, 32, 26, 15, 19, 72, 214, 186, 101, 12, 6, 13],
            "gap_months": (1, 7),
            "composition": [(4, 0.86, 0.91), (6, 0.06, 0.88), (1, 0.04, 0.74), (7, 0.02, 0.6), (0, 0.01, 0.86), (2, 0.01, 0.55)],
            "change": [("Built area", 0.05, 0.06), ("Trees", 0.05, 0.04)],
            "story": "two vegetation peaks, paddy around September and wheat around February",
            "temperature_c": 24.1,
            "soil_moisture": 0.27,
            "treecover": 0.04,
            "soil": [7.9, 5.2, 55, 18],
            "elevation_m": 247,
            "slope_deg": 0.5,
            "weather": {"temperature_c": 17.4, "humidity_pct": 71, "wind_kmh": 6.1, "uv_index": 3.4},
            "daily": (20, 6),
        },
    },
    {
        "id": "sample-parcel-nashik",
        "name": "Sample parcel (Nashik, Maharashtra)",
        "lon": 73.8600,
        "lat": 20.1750,
        "notes": "Example grape-growing area near Dindori. The boundary is illustrative.",
        "profile": {
            "ndvi": [0.58, 0.51, 0.39, 0.27, 0.23, 0.34, 0.52, 0.69, 0.75, 0.71, 0.66, 0.63],
            "rain": [2, 1, 4, 7, 21, 152, 318, 241, 156, 63, 19, 5],
            "gap_months": (7,),
            "composition": [(4, 0.62, 0.82), (5, 0.12, 0.61), (7, 0.10, 0.64), (1, 0.09, 0.77), (6, 0.04, 0.86), (0, 0.03, 0.9)],
            "change": [("Cropland", 0.60, 0.62), ("Shrub and scrub", 0.14, 0.12)],
            "story": "a long green season from August to January and a dry low in April and May",
            "temperature_c": 25.0,
            "soil_moisture": 0.24,
            "treecover": 0.09,
            "soil": [7.8, 6.5, 28, 45],
            "elevation_m": 612,
            "slope_deg": 2.5,
            "weather": {"temperature_c": 23.6, "humidity_pct": 48, "wind_kmh": 8.3, "uv_index": 5.6},
            "daily": (28, 12),
        },
    },
    {
        "id": "sample-parcel-mandya",
        "name": "Sample parcel (Mandya, Karnataka)",
        "lon": 76.8600,
        "lat": 12.4900,
        "notes": "Example irrigated sugarcane and paddy area near Mandya. The boundary is illustrative.",
        "profile": {
            "ndvi": [0.69, 0.62, 0.55, 0.49, 0.52, 0.57, 0.61, 0.67, 0.73, 0.78, 0.79, 0.75],
            "rain": [3, 6, 14, 58, 121, 62, 59, 81, 136, 163, 54, 11],
            "gap_months": (7,),
            "composition": [(4, 0.74, 0.88), (1, 0.14, 0.83), (6, 0.05, 0.87), (0, 0.04, 0.91), (2, 0.03, 0.58)],
            "change": [("Trees", 0.15, 0.14), ("Built area", 0.04, 0.05)],
            "story": "vegetation that stays fairly high all year under irrigation, peaking around November",
            "temperature_c": 24.8,
            "soil_moisture": 0.31,
            "treecover": 0.15,
            "soil": [6.9, 9.1, 52, 26],
            "elevation_m": 681,
            "slope_deg": 1.5,
            "weather": {"temperature_c": 24.2, "humidity_pct": 66, "wind_kmh": 7.5, "uv_index": 6.8},
            "daily": (29, 16),
        },
    },
]


def _profile_for(lat: float, lon: float) -> dict | None:
    for parcel in SAMPLE_PARCELS:
        if abs(parcel["lat"] - lat) < 0.05 and abs(parcel["lon"] - lon) < 0.05:
            return parcel["profile"]
    return None


def _months_back(end: date, count: int = 12) -> list[tuple[int, int]]:
    cursor = month_start(end.year, end.month)
    months: list[tuple[int, int]] = []
    for _ in range(count):
        months.append((cursor.year, cursor.month))
        if cursor.month == 1:
            cursor = date(cursor.year - 1, 12, 1)
        else:
            cursor = date(cursor.year, cursor.month - 1, 1)
    months.reverse()
    return months


def _seasonal_ndvi(month: int, year: int) -> float:
    base = 0.50 + 0.14 * math.cos((month - 8) / 12.0 * 2 * math.pi)
    jitter = ((year * 13 + month * 7) % 7 - 3) * 0.004
    return round(max(0.18, min(0.86, base + jitter)), 3)


def _seasonal_rain(month: int) -> float:
    monsoon = max(0.0, math.cos((month - 8) / 12.0 * 2 * math.pi))
    winter = max(0.0, math.cos((month - 12) / 12.0 * 2 * math.pi)) * 22
    return round(8 + 210 * monsoon + winter, 1)


def sample_parcel_geometry(parcel: dict | None = None) -> dict:
    """A small square for a built-in sample parcel (Warangal by default)."""
    parcel = parcel or SAMPLE_PARCELS[0]
    lon, lat = parcel["lon"], parcel["lat"]
    d = 0.0038
    ring = [
        [lon - d, lat - d],
        [lon + d, lat - d],
        [lon + d, lat + d],
        [lon - d, lat + d],
        [lon - d, lat - d],
    ]
    return {"type": "Polygon", "coordinates": [ring]}


def build_sample_monitor(
    geometry: Any,
    start: date,
    end: date,
    area_name: str = "",
    last_seen: str | None = None,
) -> dict:
    geometry = validate_geometry(geometry)
    area_ha = approximate_area_ha(geometry)
    lon, lat = centroid_latlon(geometry)
    months = _months_back(end, 12)
    profile = _profile_for(lat, lon)
    gap_months = profile["gap_months"] if profile else (4, 5)

    records: list[dict] = []
    for year, month in months:
        current = (start.year, start.month) <= (year, month) <= (end.year, end.month)
        # Introduce realistic clear-observation gaps in the hot pre-monsoon months.
        if month in gap_months and (year, month) != (end.year, end.month):
            observations = 0
        else:
            observations = 2 + ((year + month) % 4)
        ndvi = profile["ndvi"][month - 1] if profile else _seasonal_ndvi(month, year)
        evi = round(ndvi * 0.85 + 0.02, 3)
        rain = float(profile["rain"][month - 1]) if profile else _seasonal_rain(month)
        if observations == 0:
            ndvi_value: float | None = None
            evi_value: float | None = None
            valid_fraction: float | None = None
            cloudy: float | None = None
        else:
            ndvi_value = ndvi
            evi_value = evi
            valid_fraction = round(0.55 + ((year + month) % 5) * 0.06, 2)
            cloudy = round(12 + ((year * 3 + month) % 6) * 4, 1)
        records.append(
            {
                "year": year,
                "month": month,
                "label": f"{year}-{month:02d}",
                "is_current": current,
                "ndvi": ndvi_value,
                "evi": evi_value,
                "observations": observations,
                "valid_fraction": valid_fraction,
                "cloudy_pixel_percentage": cloudy,
                "rainfall_mm": rain,
                "rainfall_days": 30 if observations else 30,
                "partial_month": is_partial_month(year, month, end),
                "ndvi_z": round(((year + month) % 5 - 2) * 0.4, 2) if ndvi_value is not None else None,
                "evi_z": round(((year + month) % 5 - 2) * 0.35, 2) if evi_value is not None else None,
                "rainfall_z": round(((year + month) % 5 - 2) * 0.5, 2),
                "ndvi_baseline": round(ndvi - 0.03, 3) if ndvi_value is not None else None,
                "evi_baseline": round(evi - 0.02, 3) if evi_value is not None else None,
                "rainfall_mm_baseline": round(rain - 15, 1),
                "trend_slope": round(-0.01 + ((month % 3) - 1) * 0.004, 4),
            }
        )

    current_rows = [row for row in records if row["is_current"] and row["ndvi"] is not None]
    clear_count = sum(row["observations"] for row in current_rows)
    valid_values = [row["valid_fraction"] for row in current_rows if row["valid_fraction"] is not None]
    mean_valid = round(sum(valid_values) / len(valid_values), 3) if valid_values else None
    requested_months = max(1, len(season_months(start, end)))
    covered = len({row["label"] for row in current_rows})
    coverage = min(1.0, covered / requested_months)
    confidence = imagery_confidence(clear_count, mean_valid, coverage)

    latest = current_rows[-1] if current_rows else None
    latest_observation = (
        {
            "date": f"{latest['label']}-15",
            "cloudy_pixel_percentage": latest["cloudy_pixel_percentage"],
            "valid_fraction": latest["valid_fraction"],
        }
        if latest
        else None
    )
    latest_date = latest_observation["date"] if latest_observation else None
    is_new = bool(latest_date and (last_seen is None or latest_date > last_seen))

    # A small, plausible land-cover composition.
    composition = [
        (4, 0.52, 0.86),
        (1, 0.18, 0.81),
        (2, 0.11, 0.68),
        (7, 0.07, 0.62),
        (6, 0.06, 0.88),
        (0, 0.04, 0.9),
        (5, 0.02, 0.55),
    ]
    if profile:
        composition = profile["composition"]
    classes = [
        {
            "code": code,
            "name": CLASS_NAMES[code],
            "fraction": fraction,
            "area_ha": round(area_ha * fraction, 2),
            "probability_mean": probability,
        }
        for code, fraction, probability in composition
    ]
    change = [
        {"class_name": "Trees", "from_fraction": 0.19, "to_fraction": 0.18, "delta": -0.01, "area_ha": round(-area_ha * 0.01, 2)},
        {"class_name": "Built area", "from_fraction": 0.05, "to_fraction": 0.06, "delta": 0.01, "area_ha": round(area_ha * 0.01, 2)},
        {"class_name": "Bare ground", "from_fraction": 0.06, "to_fraction": 0.07, "delta": 0.01, "area_ha": round(area_ha * 0.01, 2)},
    ]
    if profile:
        change = [
            {
                "class_name": name,
                "from_fraction": before,
                "to_fraction": after,
                "delta": round(after - before, 4),
                "area_ha": round(area_ha * (after - before), 2),
            }
            for name, before, after in profile["change"]
        ]
    affected = sum(item["area_ha"] for item in change if item["delta"] > 0)

    signal_level = "watch" if affected > 0.2 else "low"
    signal_label = "Watch" if signal_level == "watch" else "Low signal"

    sample_alert = {
        "date": f"{end.year}-{end.month:02d}-10",
        "type": "Land-cover change (sample)",
        "area_ha": round(max(0.1, affected), 2),
        "confidence": "medium",
        "note": "Sample disturbance signal for investigation only. Not proof of illegal activity.",
    }

    explanation = (
        "SAMPLE DATA: the last 12 months show a seasonal vegetation cycle. A small land-cover "
        "change (tree cover down, built and bare ground up) forms a signal worth a field check. "
        "This is not a live measurement and not a confirmed incident."
    )

    if profile:
        explanation = (
            f"SAMPLE DATA: the last 12 months show {profile['story']}. The values are "
            "illustrative. This is not a live measurement and not a confirmed incident."
        )

    weather = (
        {**profile["weather"], "precipitation_mm": 0.0}
        if profile
        else {"temperature_c": 28.1, "humidity_pct": 63, "wind_kmh": 9.4, "uv_index": 6.2, "precipitation_mm": 0.0}
    )
    tmax, tmin = profile["daily"] if profile else (30, 20)
    soil_values = profile["soil"] if profile else [6.7, 8.4, 42, 28]

    data_quality = {
        "min_valid_fraction": 0.20,
        "mask": "Sample mode: no Sentinel-2 scene classification mask was applied because Earth Engine is not configured.",
        "anomaly_baseline_note": "Sample baseline. On live data the anomaly uses earlier same-season observations only.",
        "layer_errors": {},
        "image_label": "Sample data — no satellite tiles are fabricated",
        "usable_image_count": clear_count,
    }

    return {
        "mode": "sample",
        "sample": True,
        "sample_notice": SAMPLE_NOTICE,
        "area": {
            "name": area_name or "Sample parcel",
            "geometry": geometry,
            "area_ha": area_ha,
            "centroid": {"lat": lat, "lon": lon},
            "sampling_scale_m": 30,
        },
        "range": {
            "requested": {"start": start.isoformat(), "end": end.isoformat()},
            "effective": {"start": start.isoformat(), "end": end.isoformat()},
            "notes": [
                "Sample mode: dates and cadence are illustrative. Live imagery depends on cloud cover and satellite revisit timing.",
            ],
        },
        "map_layers": {},
        "measured": {
            "records": records,
            "season_months": sorted({month for _, month in season_months(start, end)}),
            "clear_observation_count": clear_count,
            "latest_observation": latest_observation,
            "data_quality": data_quality,
            "rainfall_band": "precipitation (sample)",
            "rainfall_available_bands": ["precipitation"],
        },
        "experimental": {
            "label": signal_label,
            "level": signal_level,
            "model": "Sample placeholder for the unvalidated Isolation Forest signal",
            "note": SAMPLE_SIGNAL_NOTE,
            "features": ["ndvi_z", "evi_z", "trend_slope", "rainfall_z", "valid_fraction"],
            "historical_rows": 6,
            "current_rows": len(current_rows),
            "explanation": f"[Sample] The experimental signal would be reported as {signal_label}.",
            "mean_anomaly_score": 0.42 if signal_level == "watch" else 0.18,
            "thresholds": {"watch": 0.35, "elevated": 0.55},
            "threshold_note": "Sample thresholds. Live thresholds come from the parcel's own historical scores.",
            "validation": "SAMPLE. The live model is unvalidated for Telangana and is not a diagnosis.",
            "evidence": [
                {"label": "Latest NDVI vs same-month history", "value": -0.4 if signal_level == "watch" else 0.1, "unit": "standard deviations (sample)"},
                {"label": "Latest NDVI change per year (same-month trend)", "value": -0.012, "unit": "NDVI / year (sample)"},
                {"label": "Latest rainfall anomaly", "value": -0.3, "unit": "standard deviations (sample)"},
                {"label": "Usable observation fraction (quality feature)", "value": mean_valid, "unit": "fraction of pixels (sample)"},
            ],
        },
        "explanation": explanation,
        "human_review_note": (
            "SAMPLE DATA. Always verify on the ground. Alerts are signals for investigation, "
            "not proof of illegal activity."
        ),
        "data_sources": sources.DATA_SOURCES,
        "generated_at": None,
        # --- new monitoring sections ---
        "imagery": {
            "available": False,
            "latest_date": latest_date,
            "latest_valid_fraction": latest_observation["valid_fraction"] if latest_observation else None,
            "cloud_percentage": latest_observation["cloudy_pixel_percentage"] if latest_observation else None,
            "usable_image_count": clear_count,
            "observation_dates": [f"{row['label']}-15" for row in current_rows[-6:]],
            "gaps": [
                {"month": row["label"], "reason": "No clear observation (sample gap)"}
                for row in records
                if row["is_current"] and row["observations"] == 0
            ],
            "is_new_since": is_new,
            "previous_image_date": last_seen,
            "confidence": confidence,
            "layers": {},
            "image_label": "Sample data — imagery tiles require Earth Engine",
            "mask": data_quality["mask"],
            "note": "Sample mode does not fabricate satellite map tiles. Configure Earth Engine to load real imagery.",
        },
        "comparison": {
            "available": False,
            "before_date": None,
            "after_date": latest_date,
            "before_layer": None,
            "after_layer": None,
            "note": "Before/after imagery is generated from Earth Engine when configured; sample mode does not fabricate images.",
        },
        "landcover": {
            "available": True,
            "sample": True,
            "classes": classes,
            "change": change,
            "period": f"{end.year - 1}-{end.month:02d} → {end.year}-{end.month:02d}",
            "note": "Sample Dynamic World-style composition. Live values come from 10 m class probabilities.",
        },
        "rainfall": {
            "available": True,
            "sample": True,
            "band": "precipitation (sample)",
            "note": "Sample CHIRPS-style monthly totals. Live CHIRPS is about 5.6 km regional context only.",
            "latest_month": current_rows[-1]["label"] if current_rows else None,
            "monthly": [{"label": row["label"], "mm": row["rainfall_mm"]} for row in records],
        },
        "climate": {
            "available": True,
            "sample": True,
            "temperature_c": profile["temperature_c"] if profile else 27.4,
            "soil_moisture": profile["soil_moisture"] if profile else 0.23,
            "note": "Sample ERA5-Land-style regional temperature and modelled soil-moisture context, not a parcel measurement.",
        },
        "forest": {
            "available": True,
            "sample": True,
            "treecover_2000_fraction": profile["treecover"] if profile else 0.21,
            "loss_area_ha": 0.6,
            "loss_events": [{"year": end.year - 2, "area_ha": 0.4}, {"year": end.year - 1, "area_ha": 0.2}],
            "note": "Sample Hansen historical forest-loss context. Not a current land-cover map.",
        },
        "fire": {
            "available": True,
            "sample": True,
            "count": 2,
            "latest_date": f"{end.year}-{end.month:02d}-08",
            "note": "Sample regional VIIRS-style detections. A thermal detection is not proof of an illegal burn.",
        },
        "soil": {
            "available": True,
            "sample": True,
            "source": "soilgrids_sample",
            "properties": [
                {"name": "pH (water)", "value": soil_values[0], "unit": "pH"},
                {"name": "Organic carbon", "value": soil_values[1], "unit": "g/kg (sample)"},
                {"name": "Sand", "value": soil_values[2], "unit": "% (sample)"},
                {"name": "Clay", "value": soil_values[3], "unit": "% (sample)"},
            ],
            "note": "Sample coarse modelled soil estimates. Upload a Soil Health Card or lab result for parcel-specific values.",
        },
        "terrain": {
            "available": True,
            "sample": True,
            "elevation_m": profile["elevation_m"] if profile else 286,
            "slope_deg": profile["slope_deg"] if profile else 1.8,
            "note": "Sample SRTM-style elevation and slope context.",
        },
        "forecast": {
            "available": True,
            "sample": True,
            "source": "Open-Meteo (sample)",
            "attribution": "Sample values. Live forecasts use Open-Meteo under its noncommercial-use terms.",
            "current": weather,
            "daily": [
                {"date": f"{end.year}-{end.month:02d}-{day:02d}", "tmax": tmax + day % 3, "tmin": tmin + day % 2, "rain_mm": 0 if day % 3 else 4.2}
                for day in range(1, 6)
            ],
            "note": "Sample short-term forecast. A forecast is not an observation.",
        },
        "alerts": {
            "available": True,
            "sample": True,
            "source": "Sample disturbance signal",
            "count": 1,
            "items": [sample_alert],
            "note": "Sample alert shown for investigation only. Not proof of illegal activity. Configure GNW_ALERTS_ASSET for an optional live comparison layer.",
        },
        "confidence": confidence,
        "new_imagery": {
            "is_new": is_new,
            "previous_image_date": last_seen,
            "latest_date": latest_date,
            "note": "Sample check. Live mode compares against the last image date recorded for this parcel.",
        },
    }
