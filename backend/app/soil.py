"""SoilGrids modelled soil properties via the ISRIC REST API.

SoilGrids is a global 250 m model, not a laboratory measurement. Where a farmer
has a Soil Health Card or lab result, the locally stored override should be
preferred over these values.
"""

from __future__ import annotations

import json
import urllib.parse
import urllib.request
from typing import Any

from .config import settings

REST_URL = "https://rest.isric.org/soilgrids/v2.0/properties/query"

# SoilGrids property -> (display name, conversion divisor, unit)
PROPERTIES: dict[str, tuple[str, float, str]] = {
    "phh2o": ("pH (water)", 10.0, "pH"),
    "soc": ("Organic carbon", 10.0, "g/kg"),
    "sand": ("Sand", 10.0, "%"),
    "clay": ("Clay", 10.0, "%"),
}


def summary(lat: float, lon: float) -> dict:
    params: list[tuple[str, str]] = [
        ("lon", f"{lon:.5f}"),
        ("lat", f"{lat:.5f}"),
        ("depth", "0-5cm"),
        ("value", "mean"),
    ]
    for prop in PROPERTIES:
        params.append(("property", prop))
    url = REST_URL + "?" + urllib.parse.urlencode(params)

    try:
        request = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(request, timeout=settings.soil_timeout) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except Exception as exc:
        return {
            "available": False,
            "source": "SoilGrids (ISRIC)",
            "note": (
                "SoilGrids could not be reached from this environment. Add a Soil Health Card "
                "or laboratory result for parcel-specific soil values. "
                f"({type(exc).__name__})"
            ),
        }

    layers = payload.get("properties", {}).get("layers", [])
    values: list[dict[str, Any]] = []
    for layer in layers:
        name = str(layer.get("name", ""))
        meta = PROPERTIES.get(name)
        if not meta:
            continue
        try:
            mean = layer["depths"][0]["values"]["mean"]
            raw = float(mean)
        except (KeyError, IndexError, TypeError, ValueError):
            continue
        display, divisor, unit = meta
        values.append(
            {
                "name": display,
                "value": round(raw / divisor, 2),
                "unit": unit,
                "raw": raw,
            }
        )

    if not values:
        return {
            "available": False,
            "source": "SoilGrids (ISRIC)",
            "note": "SoilGrids returned no values at this location.",
        }

    return {
        "available": True,
        "source": "SoilGrids (ISRIC), 0-5 cm mean",
        "properties": values,
        "note": (
            "Global 250 m modelled soil properties, not a laboratory measurement. Prefer an "
            "uploaded Soil Health Card or lab result for field decisions."
        ),
    }
