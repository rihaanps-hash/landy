"""Geometry validation and approximate area calculation (no EE dependency)."""

from __future__ import annotations

import math
from typing import Any

from .errors import InvalidAreaError

EARTH_RADIUS_M = 6_371_008.8  # mean Earth radius, WGS-84 approximation


def validate_geometry(geometry: Any) -> dict:
    if not isinstance(geometry, dict):
        raise InvalidAreaError("No area geometry was supplied. Select a district or draw a polygon.")
    gtype = geometry.get("type")
    if gtype not in {"Polygon", "MultiPolygon"}:
        raise InvalidAreaError(
            "The selected shape must be a Polygon or MultiPolygon. Please draw a closed area."
        )
    coords = geometry.get("coordinates")
    if not isinstance(coords, list) or not coords:
        raise InvalidAreaError("The selected area has no coordinates.")
    polygons = coords if gtype == "MultiPolygon" else [coords]
    for polygon in polygons:
        if not polygon or not isinstance(polygon[0], list):
            raise InvalidAreaError("The selected area has an invalid ring.")
        ring = polygon[0]
        if len(ring) < 4:
            raise InvalidAreaError("A drawn area needs at least three corners before it can be closed.")
        for point in ring:
            if not isinstance(point, (list, tuple)) or len(point) < 2:
                raise InvalidAreaError("The selected area contains an invalid point.")
            lon, lat = float(point[0]), float(point[1])
            if not (-180 <= lon <= 180 and -85 <= lat <= 85):
                raise InvalidAreaError("Area coordinates are outside the supported latitude/longitude range.")
    if gtype == "Polygon":
        ring = coords[0]
        if list(ring[0])[:2] != list(ring[-1])[:2]:
            coords = [ring + [ring[0]]]
            geometry = {**geometry, "coordinates": coords}
    return geometry


def polygonal_geometry(geometry: Any) -> dict | None:
    """Reduce a GeoJSON geometry to Polygon/MultiPolygon.

    FAO GAUL features can be returned as GeometryCollections that mix polygons
    with boundary lines. The dashboard needs a polygon for area calculations
    and district selection, so keep only the polygonal parts.
    """
    if not isinstance(geometry, dict):
        return None
    gtype = geometry.get("type")
    if gtype in {"Polygon", "MultiPolygon"}:
        return geometry
    if gtype != "GeometryCollection":
        return None
    polygons: list = []
    for part in geometry.get("geometries") or []:
        normalised = polygonal_geometry(part)
        if normalised is None:
            continue
        if normalised["type"] == "Polygon":
            polygons.append(normalised["coordinates"])
        else:
            polygons.extend(normalised["coordinates"])
    if not polygons:
        return None
    return {"type": "MultiPolygon", "coordinates": polygons}



def _ring_area_ha(ring: list) -> float:
    """Spherical excess area of a closed lat/lon ring, in hectares."""
    total = 0.0
    for index in range(len(ring) - 1):
        lon1, lat1 = float(ring[index][0]), float(ring[index][1])
        lon2, lat2 = float(ring[index + 1][0]), float(ring[index + 1][1])
        total += math.radians(lon2 - lon1) * (
            2.0 + math.sin(math.radians(lat1)) + math.sin(math.radians(lat2))
        )
    return abs(total * EARTH_RADIUS_M**2 / 2.0) / 10_000.0


def approximate_area_ha(geometry: dict) -> float:
    """Approximate area of the selected polygon, in hectares."""
    gtype = geometry.get("type")
    polygons = geometry.get("coordinates", []) if gtype == "MultiPolygon" else [geometry.get("coordinates", [])]
    return round(sum(_ring_area_ha(polygon[0]) for polygon in polygons if polygon), 2)


def analysis_scale(area_ha: float) -> int:
    """Use finer sampling for small parcels, coarser sampling for districts."""
    if area_ha < 500:
        return 30
    if area_ha < 5_000:
        return 100
    return 250


def centroid_latlon(geometry: dict) -> tuple[float, float]:
    """Return (lon, lat) of a point inside the largest polygon of the geometry.

    Used for the map pin and for point lookups (weather, soil). The first part of
    a MultiPolygon can be a tiny sliver, and a concave shape's centroid can fall
    outside it, so both cases are handled.
    """
    coords = geometry["coordinates"]
    polygons = coords if geometry.get("type") == "MultiPolygon" else [coords]
    polygon = max(polygons, key=lambda item: _ring_area_ha(item[0]))
    rings = [
        [(float(point[0]), float(point[1])) for point in ring if len(point) >= 2]
        for ring in polygon
    ]
    outer = rings[0] if rings else []
    if not outer:
        return (78.4867, 17.3850)  # Telangana approximate centre, map label only

    # Area-weighted centroid, computed relative to the first point for precision.
    x0, y0 = outer[0]
    twice_area = cx = cy = 0.0
    for (x1, y1), (x2, y2) in zip(outer, outer[1:] + outer[:1]):
        ax, ay, bx, by = x1 - x0, y1 - y0, x2 - x0, y2 - y0
        cross = ax * by - bx * ay
        twice_area += cross
        cx += (ax + bx) * cross
        cy += (ay + by) * cross
    lon = x0 + cx / (3 * twice_area) if twice_area else x0
    lat = y0 + cy / (3 * twice_area) if twice_area else y0

    crossings = sorted(
        x1 + (lat - y1) * (x2 - x1) / (y2 - y1)
        for ring in rings
        for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1])
        if (y1 > lat) != (y2 > lat)
    )
    spans = list(zip(crossings[0::2], crossings[1::2]))
    if spans and not any(left < lon < right for left, right in spans):
        left, right = max(spans, key=lambda span: span[1] - span[0])
        lon = (left + right) / 2
    return round(lon, 5), round(lat, 5)
