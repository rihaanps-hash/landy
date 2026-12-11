"""Assemble per-parcel monitoring sections from live Earth Engine data.

Each section is isolated: one unavailable dataset must not stop the rest of the
report. Every failure is recorded in ``data_quality.layer_errors`` and shown as
an unavailable section with a readable note.
"""

from __future__ import annotations

from datetime import date
from time import perf_counter
from typing import Any, Callable

from . import (
    alerts,
    climate,
    fire,
    forest,
    forecast,
    imagery,
    landcover,
    soil,
    terrain,
)
from .confidence import imagery_confidence
from .config import settings
from .geo import centroid_latlon


class _Collector:
    def __init__(self) -> None:
        self.errors: dict[str, str] = {}

    def get(self, name: str, fn: Callable[[], dict]) -> dict:
        started = perf_counter()
        try:
            return fn()
        except Exception as exc:  # noqa: BLE001 - dataset failures are expected
            self.errors[name] = f"{type(exc).__name__}: {exc}"
            return {
                "available": False,
                "note": f"The {name} dataset could not be retrieved in this run.",
            }
        finally:
            print(
                f"LANDY_TIMING monitoring.{name} {perf_counter() - started:.1f}s",
                flush=True,
            )


def attach(
    ee: Any,
    geometry: dict,
    start: date,
    end: date,
    scale: int,
    result: dict,
    scan_mode: bool = False,
) -> dict:
    """Add monitoring sections to a live analysis result and return it."""
    collector = _Collector()
    measured = result.get("measured", {})
    current_rows = [row for row in measured.get("records", []) if row.get("is_current")]
    observed_months = {
        row["label"] for row in current_rows if (row.get("observations") or 0) > 0
    }
    requested_months = [row["label"] for row in current_rows]
    coverage = len(observed_months) / max(1, len(requested_months))
    valid_values = [
        row["valid_fraction"]
        for row in current_rows
        if row.get("valid_fraction") is not None
    ]
    mean_valid = sum(valid_values) / len(valid_values) if valid_values else None

    if scan_mode:
        latest_info = measured.get("latest_observation") or {}
        observations: list[dict] = []
        latest = latest_info if latest_info.get("date") else None
    else:
        observation_rows = collector.get(
            "imagery",
            lambda: {
                "available": True,
                "observations": imagery.observations(ee, geometry, start, end, scale),
            },
        )
        observations = observation_rows.get("observations", [])
        latest = observations[0] if observations else None
    confidence = imagery_confidence(
        int(measured.get("clear_observation_count") or 0), mean_valid, coverage
    )
    scan_note = (
        " This large-area scan skips the per-image observation list and the before/after "
        "comparison so the request stays within the serverless time limit."
        if scan_mode
        else ""
    )

    result["imagery"] = {
        "available": bool(observations) or bool(latest),
        "latest_date": latest["date"] if latest else None,
        "latest_valid_fraction": latest.get("valid_fraction") if latest else None,
        "cloud_percentage": latest.get("cloudy_pixel_percentage") if latest else None,
        "usable_image_count": int(measured.get("clear_observation_count") or 0),
        "observation_dates": [item["date"] for item in observations],
        "observations": observations,
        "gaps": [
            {"month": label, "reason": "No cloud-free Sentinel-2 observation in this month"}
            for label in requested_months
            if label not in observed_months
        ],
        "confidence": confidence,
        "layers": result.get("map_layers", {}),
        "image_label": "Latest available clear observation (not real-time imagery)",
        "mask": measured.get("data_quality", {}).get("mask", ""),
        "note": (
            "Observation dates depend on cloud cover and satellite revisit timing. Missing "
            "months are data gaps, not proof that nothing happened." + scan_note
        ),
    }

    if scan_mode:
        result["comparison"] = {
            "available": False,
            "note": (
                "The before/after comparison is skipped for large-area scans so the response "
                "stays within the serverless time limit. Analyse a parcel for comparison imagery."
            ),
        }
    else:
        result["comparison"] = collector.get(
            "comparison", lambda: imagery.comparison(ee, geometry, start, end, scale)
        )

    area_ha = float(result.get("area", {}).get("area_ha") or 0)
    state_scan = area_ha >= settings.state_area_threshold_ha
    landcover_scale = max(scale, settings.state_landcover_scale_m) if state_scan else scale
    result["landcover"] = collector.get(
        "landcover",
        lambda: landcover.composition(
            ee,
            geometry,
            start,
            end,
            area_ha,
            landcover_scale,
            compare_before=not state_scan,
        ),
    )
    result["climate"] = collector.get(
        "climate", lambda: climate.summary(ee, geometry, start, end)
    )
    result["forest"] = collector.get(
        "forest", lambda: forest.summary(ee, geometry, scale)
    )
    if state_scan:
        result["fire"] = {
            "available": False,
            "note": (
                "Active-fire detections are not summarized for whole-state scans because the "
                "query is too variable to finish reliably in the serverless time limit. Select "
                "a district or parcel for VIIRS detections."
            ),
        }
    else:
        result["fire"] = collector.get(
            "fire", lambda: fire.detections(ee, geometry, start, end)
        )
    result["terrain"] = collector.get(
        "terrain", lambda: terrain.summary(ee, geometry, scale)
    )
    result["alerts"] = collector.get(
        "alerts", lambda: alerts.summary(ee, geometry, start, end)
    )

    lon, lat = centroid_latlon(geometry)
    result["soil"] = collector.get("soil", lambda: soil.summary(lat, lon))
    result["forecast"] = collector.get("forecast", lambda: forecast.summary(lat, lon))

    result["confidence"] = confidence
    result.setdefault("measured", {}).setdefault("data_quality", {})[
        "layer_errors"
    ].update({f"monitoring_{key}": value for key, value in collector.errors.items()})
    return result
