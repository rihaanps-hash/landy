"""Build and persist shareable incident-report payloads.

Reports are stored locally and shared through a compact snapshot token. The
token carries the report itself, so a link still works on another serverless
instance where the local database is empty. Reports are investigation
summaries, not legal findings.
"""

from __future__ import annotations

import base64
import json
import math
import secrets
import zlib
from datetime import datetime, timezone
from typing import Any

from . import store
from .errors import LandyError
from .geo import validate_geometry

DISCLAIMER = (
    "This report is a land-monitoring signal for investigation. It is not proof of illegal "
    "activity, a legal finding, or a substitute for a field visit and local knowledge."
)

# Keep the URL below common proxy request-line limits (about 8-16 KB). Larger
# reports fall back to a database-only token.
MAX_SHARE_TOKEN = 12_000
MAX_SHARE_PAYLOAD = 1_000_000


def _number(value: Any, default: float | None = None) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    return number if math.isfinite(number) else default


def _text(value: Any, default: str = "") -> str:
    return value if isinstance(value, str) else default


def _safe_url(value: Any) -> str | None:
    text = _text(value)
    if text.startswith("/api/uploads/") or text.startswith("https://") or text.startswith("http://"):
        return text
    return None


def _records(value: Any) -> list[dict]:
    return [item for item in value if isinstance(item, dict)] if isinstance(value, list) else []


def encode_share_token(payload: dict) -> str:
    raw = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return base64.urlsafe_b64encode(zlib.compress(raw, 9)).rstrip(b"=").decode("ascii")


def _normalise_shared(payload: Any) -> dict | None:
    """Validate a decoded snapshot before it is rendered as a report."""
    if not isinstance(payload, dict):
        return None
    parcel = payload.get("parcel")
    if not isinstance(parcel, dict):
        return None
    try:
        geometry = validate_geometry(parcel.get("geometry"))
    except LandyError:
        return None

    observation = payload.get("observation") if isinstance(payload.get("observation"), dict) else {}
    period = observation.get("period") if isinstance(observation.get("period"), dict) else None
    before_after = payload.get("before_after") if isinstance(payload.get("before_after"), dict) else {}
    land_cover = payload.get("land_cover") if isinstance(payload.get("land_cover"), dict) else {}
    alerts = payload.get("alerts") if isinstance(payload.get("alerts"), dict) else {}
    confidence = observation.get("confidence") if isinstance(observation.get("confidence"), dict) else {}
    centroid = parcel.get("centroid") if isinstance(parcel.get("centroid"), dict) else {}

    return {
        "title": _text(payload.get("title"), "Shared land-monitoring report")[:200],
        "created_at": _text(payload.get("created_at")),
        "mode": "live" if payload.get("mode") == "live" else "sample",
        "sample": bool(payload.get("sample", True)),
        "parcel": {
            "id": _text(parcel.get("id")),
            "name": _text(parcel.get("name"), "Shared parcel")[:200],
            "geometry": geometry,
            "area_ha": _number(parcel.get("area_ha"), 0.0) or 0.0,
            "centroid": {
                "lat": _number(centroid.get("lat")),
                "lon": _number(centroid.get("lon")),
            },
            "notes": _text(parcel.get("notes")),
        },
        "observation": {
            "latest_image_date": _text(observation.get("latest_image_date")) or None,
            "period": (
                {
                    "start": _text(period.get("start")),
                    "end": _text(period.get("end")),
                }
                if period
                else None
            ),
            "confidence": confidence,
            "observation_dates": [
                value for value in observation.get("observation_dates", []) if isinstance(value, str)
            ][:200]
            if isinstance(observation.get("observation_dates"), list)
            else [],
            "cloud_percentage": _number(observation.get("cloud_percentage")),
            "gaps": _records(observation.get("gaps"))[:200],
        },
        "before_after": {
            "available": bool(before_after.get("available")),
            "before_date": _text(before_after.get("before_date")) or None,
            "after_date": _text(before_after.get("after_date")) or None,
            "before_thumbnail": _safe_url(before_after.get("before_thumbnail")),
            "after_thumbnail": _safe_url(before_after.get("after_thumbnail")),
            "before_observations": _number(before_after.get("before_observations")),
            "after_observations": _number(before_after.get("after_observations")),
            "note": _text(before_after.get("note")),
        },
        "land_cover": {
            "classes": _records(land_cover.get("classes"))[:100],
            "change": _records(land_cover.get("change"))[:100],
            "period": _text(land_cover.get("period")) or None,
            "note": _text(land_cover.get("note")),
        },
        "estimated_affected_area_ha": _number(payload.get("estimated_affected_area_ha"), 0.0) or 0.0,
        "alerts": {
            "available": bool(alerts.get("available")),
            "source": _text(alerts.get("source")),
            "count": int(_number(alerts.get("count"), 0) or 0),
            "items": _records(alerts.get("items"))[:100],
            "note": _text(alerts.get("note")),
        },
        "field_notes": _records(payload.get("field_notes"))[:500],
        "photos": [
            {
                "id": _text(photo.get("id")),
                "url": _safe_url(photo.get("url")) or "",
                "caption": _text(photo.get("caption")),
                "taken_date": _text(photo.get("taken_date")),
                "original_name": _text(photo.get("original_name")),
            }
            for photo in _records(payload.get("photos"))[:100]
        ],
        "soil": _records(payload.get("soil"))[:100],
        "restoration": _records(payload.get("restoration"))[:100],
        "signal_explanation": _text(payload.get("signal_explanation")) or None,
        "data_sources": [
            {
                "name": _text(source.get("name"), "Dataset")[:200],
                "url": _safe_url(source.get("url")),
                "collection": _text(source.get("collection")) or None,
            }
            for source in _records(payload.get("data_sources"))[:50]
        ],
        "disclaimer": _text(payload.get("disclaimer"), DISCLAIMER),
    }


def decode_share_token(token: str) -> dict | None:
    if not token or len(token) > MAX_SHARE_TOKEN:
        return None
    try:
        padding = "=" * (-len(token) % 4)
        raw = zlib.decompress(base64.urlsafe_b64decode(token + padding))
    except (ValueError, zlib.error):
        return None
    if len(raw) > MAX_SHARE_PAYLOAD:
        return None
    try:
        payload = json.loads(raw)
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None
    return _normalise_shared(payload)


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


def build_payload(parcel_id: str, title: str, analysis: dict, owner_id: str) -> dict:
    parcel = store.get_parcel(parcel_id, owner_id)
    notebook = store.list_notebook(parcel_id, owner_id)
    photos = store.list_photos(parcel_id, owner_id)
    soil = store.list_soil(parcel_id, owner_id)
    restoration = store.list_restoration(parcel_id, owner_id)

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


def create_share(parcel_id: str, title: str, analysis: dict, owner_id: str) -> dict:
    payload = build_payload(parcel_id, title, analysis, owner_id)
    token = encode_share_token(payload)
    if len(token) > MAX_SHARE_TOKEN:
        token = secrets.token_urlsafe(18)
    return store.create_report(owner_id, parcel_id, title, payload, token)
