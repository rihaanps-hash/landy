"""Spectral index calculations and display parameters.

Surface reflectance in COPERNICUS/S2_SR_HARMONIZED is stored as integer
reflectance scaled by 10,000. Bands are divided by 10,000 first so the EVI
canonical coefficient ``+1`` is applied to reflectance in the 0-1 range.
"""

from __future__ import annotations

from typing import Any

SCALE_FACTOR = 10_000.0

TRUE_COLOR_VIS = {"bands": ["B4", "B3", "B2"], "min": 0, "max": 3000, "gamma": 1.2}
NDVI_VIS = {
    "bands": ["NDVI"],
    "min": -0.2,
    "max": 0.8,
    "palette": ["#8d6e63", "#d7ccc8", "#f5f5f5", "#a5d6a7", "#2e7d32"],
}
EVI_VIS = {
    "bands": ["EVI"],
    "min": -0.2,
    "max": 0.8,
    "palette": ["#8d6e63", "#d7ccc8", "#f5f5f5", "#9ccc65", "#1b5e20"],
}
ANOMALY_VIS = {
    "bands": ["NDVI_anomaly"],
    "min": -2,
    "max": 2,
    "palette": ["#b71c1c", "#ef9a9a", "#f5f5f5", "#90caf9", "#1565c0"],
}

NDVI_FORMULA = "NDVI = (B8 - B4) / (B8 + B4)"
EVI_FORMULA = "EVI = 2.5 * (B8 - B4) / (B8 + 6*B4 - 7.5*B2 + 1), with B8/B4/B2 divided by 10,000 first"


def reflectance(image: Any, band: str) -> Any:
    return image.select(band).divide(SCALE_FACTOR)


def ndvi(image: Any) -> Any:
    nir = reflectance(image, "B8")
    red = reflectance(image, "B4")
    return nir.subtract(red).divide(nir.add(red).max(0.0001)).rename("NDVI")


def evi(image: Any) -> Any:
    nir = reflectance(image, "B8")
    red = reflectance(image, "B4")
    blue = reflectance(image, "B2")
    denominator = nir.add(red.multiply(6.0)).subtract(blue.multiply(7.5)).add(1.0)
    return nir.subtract(red).divide(denominator.max(0.0001)).multiply(2.5).rename("EVI")
