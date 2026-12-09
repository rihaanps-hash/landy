"""Build and persist shareable incident-report payloads.

Reports are stored locally and shared through an unguessable token. They are
incident-investigation summaries, not legal findings.
"""

from __future__ import annotations

import secrets
from datetime import datetime, timezone
from typing import Any

from . import store

DISCLAIMER = (
    "This report is a land-monitoring signal for investigation. It is not proof of illegal "
    "activity, a legal finding, or a substitute for a field visit and local knowledge."
)


def _affected_area(analysis: dict) -> float:
    change = (analysis.get("landcover") or {}).get("change") or []
    total = 0.0
    for item in change:
        if item.get("delta", 0) < 0 and item.get("class_name") in {
            "Trees",
            "Grass",
            "Shrub and scrub",
            "Cropland",
            "Flooded vegetation",
        }:
            total += abs(float(item.get("area_ha") or 0))
    return round(total, 2)


def build_payload(parcel_id: str, title: str, analysis: dict) -> dict:
    parcel = store.get_parcel(parcel_id)
    notebook = store.list_notebook(parcel_id)
    photos = store.list_photos(parcel_id)
    soil = store.list_soil(parcel_id)
    restoration = store.list_restoration(parcel_id)

    latest = (analysis.get("imagery") or {}).get("latest_date") or (
        (analysis.get("measured") or {}).get("latest_observation") or {}
    ).get("date")
    confidence = analysis.get("confidence") or {}
    comparison = analysis.get("comparison") or {}
    landcover = analysis.get("landcover") or {}
    alerts = analysis.get("alerts") or {}

    return {
        "title": title,
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "mode": analysis.get("mode", "sample"),
        "sample": bool(analysis.get("sample")),
        "parcel": {
            "id": parcel["id"],
            "name": parcel["name"],
            "geometry": parcel["geometry"],
            "area_ha": parcel["area_ha"],
            "centroid": parcel["centroid"],
            "notes": parcel["notes"],
        },
        "observation": {
            "latest_image_date": latest,
            "period": (analysis.get("range") or {}).get("effective"),
            "confidence": confidence,
            "observation_dates": (analysis.get("imagery") or {}).get("observation_dates", []),
            "cloud_percentage": (analysis.get("imagery") or {}).get("cloud_percentage"),
            "gaps": (analysis.get("imagery") or {}).get("gaps", []),
        },
        "before_after": {
            "available": comparison.get("available", False),
            "before_date": comparison.get("before_date"),
            "after_date": comparison.get("after_date"),
            "before_thumbnail": comparison.get("before_thumbnail"),
            "after_thumbnail": comparison.get("after_thumbnail"),
            "before_observations": comparison.get("before_observations"),
            "after_observations": comparison.get("after_observations"),
            "note": comparison.get("note"),
        },
        "land_cover": {
            "classes": landcover.get("classes", []),
            "change": landcover.get("change", []),
            "period": landcover.get("period"),
            "note": landcover.get("note"),
        },
        "estimated_affected_area_ha": _affected_area(analysis),
        "alerts": alerts,
        "field_notes": notebook,
        "photos": photos,
        "soil": soil,
        "restoration": restoration,
        "signal_explanation": analysis.get("explanation"),
        "data_sources": analysis.get("data_sources", []),
        "disclaimer": DISCLAIMER,
    }


def create_share(parcel_id: str, title: str, analysis: dict) -> dict:
    payload = build_payload(parcel_id, title, analysis)
    token = secrets.token_urlsafe(18)
    return store.create_report(parcel_id, title, payload, token)
