"""FAO GAUL 2025 boundaries, discovered from the live collection.

Field names and codes are not assumed. The collection is inspected first and
India / Telangana are located by matching actual property values.
"""

from __future__ import annotations

from typing import Any

from .errors import DataUnavailableError
from .geo import polygonal_geometry

LEVEL1 = "FAO/GAUL_SIMPLIFIED_500m/2025/level1"
LEVEL2 = "FAO/GAUL_SIMPLIFIED_500m/2025/level2"

BOUNDARY_NOTES = [
    "Source: FAO GAUL 2025 simplified 500 m boundaries via Google Earth Engine.",
    "These are simplified administrative boundaries, not property or survey boundaries.",
    "A user-drawn polygon is only an area of interest, not an official land record.",
]


def _string_fields(feature: dict) -> dict[str, str]:
    properties = feature.get("properties") or {}
    return {
        str(key): str(value).strip()
        for key, value in properties.items()
        if isinstance(value, str) and value.strip()
    }


def _find_value(features: list[dict], wanted: str) -> tuple[str, str] | None:
    target = wanted.casefold()
    for feature in features:
        for key, value in _string_fields(feature).items():
            if value.casefold() == target:
                return key, value
    return None


def _discover_district_field(features: list[dict], excluded: set[str]) -> str | None:
    if not features:
        return None
    keys: set[str] = set()
    for feature in features:
        keys.update(_string_fields(feature).keys())
    candidates = [key for key in keys if key not in excluded]
    if not candidates:
        return None

    def score(key: str) -> tuple[float, float, float]:
        values = [_string_fields(feature).get(key) for feature in features]
        present = [value for value in values if value]
        uniqueness = len(set(present)) / max(len(present), 1)
        name_bonus = 1.0 if "name" in key.casefold() else 0.0
        district_bonus = 1.0 if any(token in key.casefold() for token in ("adm2", "district")) else 0.0
        return (name_bonus + district_bonus, uniqueness, len(present))

    return max(candidates, key=score)


def load_boundaries(ee: Any) -> dict:
    """Return India state context, Telangana and its districts as GeoJSON."""
    # A bounded read is enough to discover the schema and find India/Telangana.
    india_bbox = ee.Geometry.Rectangle([68, 6, 98, 36])
    sample = ee.FeatureCollection(LEVEL1).filterBounds(india_bbox).getInfo()
    sample_features = sample.get("features", []) if sample else []
    if not sample_features:
        raise DataUnavailableError("FAO GAUL level 1 returned no features near India.")

    country_match = _find_value(sample_features, "India")
    if not country_match:
        raise DataUnavailableError(
            "Could not identify India in the live FAO GAUL collection. The boundary fields "
            "differ from expectations; no substitute boundaries are used."
        )
    country_field, country_value = country_match

    india_features_collection = ee.FeatureCollection(LEVEL1).filter(
        ee.Filter.eq(country_field, country_value)
    )
    india_geojson = india_features_collection.getInfo()
    india_features = india_geojson.get("features", []) if india_geojson else []
    if not india_features:
        raise DataUnavailableError("FAO GAUL returned no first-level features for India.")

    state_match: tuple[str, str] | None = None
    state_feature: dict | None = None
    for feature in india_features:
        for key, value in _string_fields(feature).items():
            if "telangana" in value.casefold():
                state_match = (key, value)
                state_feature = feature
                break
        if state_match:
            break
    if not state_match or not state_feature:
        raise DataUnavailableError(
            "Could not identify Telangana in the live FAO GAUL collection; boundaries are "
            "not guessed."
        )
    state_field, state_value = state_match

    state_shape = polygonal_geometry(state_feature.get("geometry"))
    if state_shape is None:
        raise DataUnavailableError(
            "The live Telangana boundary has no polygonal geometry, so it cannot be used as a map area."
        )
    state_geometry = ee.Geometry(state_shape)
    level2 = ee.FeatureCollection(LEVEL2)
    # GAUL 2025 includes a numeric first-level code shared by the level-1 and
    # level-2 collections. Prefer it when matching the state across collections;
    # the display-name value can differ between the two tables.
    state_properties = state_feature.get("properties") or {}
    state_code = state_properties.get("GAUL1_CODE")
    if state_code is not None:
        districts_collection = level2.filter(ee.Filter.eq("GAUL1_CODE", state_code))
    else:
        districts_collection = level2.filter(ee.Filter.eq(state_field, state_value))
    if not districts_collection.size().getInfo():
        # The field name can differ between levels; discover it from real values.
        sample_l2 = level2.filterBounds(state_geometry).getInfo()
        found: tuple[str, str] | None = None
        for feature in sample_l2.get("features", []) if sample_l2 else []:
            for key, value in _string_fields(feature).items():
                if value.casefold() == state_value.casefold():
                    found = (key, value)
                    break
            if found:
                break
        if not found:
            raise DataUnavailableError(
                "Could not match Telangana to FAO GAUL level 2 using actual property values."
            )
        state_field, state_value = found
        districts_collection = level2.filter(ee.Filter.eq(state_field, state_value))

    districts_geojson = districts_collection.getInfo()
    district_features = districts_geojson.get("features", []) if districts_geojson else []
    if not district_features:
        raise DataUnavailableError("FAO GAUL returned no districts for Telangana.")

    district_fields = {country_field, state_field, "GAUL0_NAME", "GAUL1_NAME"}
    has_gaul2_name = any(
        "GAUL2_NAME" in _string_fields(feature) for feature in district_features
    )
    district_field = (
        "GAUL2_NAME"
        if has_gaul2_name
        else _discover_district_field(district_features, district_fields)
    )
    districts: list[dict] = []
    for feature in district_features:
        shape = polygonal_geometry(feature.get("geometry"))
        if shape is None:
            continue
        fields = _string_fields(feature)
        name = fields.get(district_field or "", "")
        if not name:
            name = fields.get("NAME") or fields.get("name") or "Unnamed district"
        districts.append(
            {
                "name": name,
                "properties": {
                    key: value
                    for key, value in fields.items()
                    if key not in {country_field}
                },
                "geometry": shape,
            }
        )
    districts.sort(key=lambda item: item["name"].casefold())

    return {
        "state": {
            "name": state_value,
            "field": state_field,
            "geometry": state_shape,
        },
        "districts": districts,
        "neighbours": india_features,
        "discovered": {
            "country_field": country_field,
            "country_value": country_value,
            "state_field": state_field,
            "state_value": state_value,
            "district_field": district_field,
        },
        "notes": BOUNDARY_NOTES,
        "sources": {
            "level1": LEVEL1,
            "level2": LEVEL2,
        },
    }
