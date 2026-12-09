"""Import parcel geometry from GeoJSON or KML text."""

from __future__ import annotations

import json
import xml.etree.ElementTree as ET
from typing import Any

from .errors import InvalidAreaError
from .geo import validate_geometry


def _kml_coordinates(text: str | None) -> list[list[float]]:
    if not text:
        raise InvalidAreaError("The KML file contains an empty coordinate list.")
    ring: list[list[float]] = []
    for chunk in text.replace("\n", " ").split():
        parts = chunk.split(",")
        if len(parts) < 2:
            continue
        try:
            lon, lat = float(parts[0]), float(parts[1])
        except ValueError:
            continue
        ring.append([lon, lat])
    if len(ring) < 3:
        raise InvalidAreaError("The KML polygon needs at least three corners.")
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    return ring


def _local(name: str) -> str:
    return name.split("}")[-1]


def parse_kml(content: str) -> dict:
    try:
        root = ET.fromstring(content)
    except ET.ParseError as exc:
        raise InvalidAreaError(f"The KML file could not be parsed: {exc}") from exc

    polygons: list[list[list[float]]] = []
    for element in root.iter():
        if _local(element.tag) != "Polygon":
            continue
        rings: list[list[list[float]]] = []
        for child in element.iter():
            if _local(child.tag) == "coordinates":
                rings.append(_kml_coordinates(child.text))
        if rings:
            polygons.append(rings)

    if not polygons:
        raise InvalidAreaError("No polygon was found in the KML file.")

    if len(polygons) == 1:
        geometry = {"type": "Polygon", "coordinates": polygons[0]}
    else:
        geometry = {"type": "MultiPolygon", "coordinates": polygons}
    return validate_geometry(geometry)


def parse_geojson(content: str) -> dict:
    try:
        payload = json.loads(content)
    except json.JSONDecodeError as exc:
        raise InvalidAreaError(f"The GeoJSON could not be parsed: {exc}") from exc

    if payload.get("type") == "FeatureCollection":
        features = payload.get("features") or []
        if not features:
            raise InvalidAreaError("The GeoJSON FeatureCollection is empty.")
        payload = features[0].get("geometry") or {}

    if payload.get("type") == "Feature":
        payload = payload.get("geometry") or {}

    return validate_geometry(payload)


def parse_geometry(content: str, fmt: str) -> dict:
    """Parse raw text as GeoJSON or KML into a validated polygon."""
    option = fmt.strip().lower()
    if option in {"kml", "application/vnd.google-earth.kml+xml"}:
        return parse_kml(content)
    if option in {"geojson", "json", "application/geo+json"}:
        return parse_geojson(content)
    stripped = content.lstrip()
    if stripped.startswith("<"):
        return parse_kml(content)
    return parse_geojson(content)
