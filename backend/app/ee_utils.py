"""Small helpers shared by Earth Engine query modules."""

from __future__ import annotations

from typing import Any


def map_url(image: Any, vis_params: dict) -> str:
    """Turn an EE image into a Leaflet-ready XYZ tile URL.

    Earth Engine changed the shape of ``getMapId`` across versions; both the
    old dict and the newer MapId object are supported here.
    """
    map_id = image.getMapId(vis_params)
    if isinstance(map_id, dict):
        url = map_id.get("url_format")
        if url:
            return str(url)
        fetcher = map_id.get("tile_fetcher") or {}
        url = getattr(fetcher, "url_format", None) or (
            fetcher.get("url_format") if isinstance(fetcher, dict) else None
        )
        if url:
            return str(url)
    for attribute in ("url_format", "tile_fetcher"):
        value = getattr(map_id, attribute, None)
        if attribute == "tile_fetcher" and value is not None:
            value = getattr(value, "url_format", None)
        if isinstance(value, str) and value:
            return value
    raise RuntimeError("Earth Engine returned a map ID without a tile URL.")


def safe_number(value: Any) -> float | None:
    """Convert EE/getInfo numbers to JSON-safe floats, preserving nulls."""
    if value is None:
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if number != number:  # NaN
        return None
    return round(number, 4)
