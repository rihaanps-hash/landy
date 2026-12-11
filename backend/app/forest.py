"""Hansen Global Forest Change historical context."""

from __future__ import annotations

from typing import Any

from .ee_utils import safe_number

COLLECTION = "UMD/hansen/global_forest_change_2023_v1_11"
FIRST_LOSS_YEAR = 2001


def summary(ee: Any, geometry_dict: dict, scale: int = 30) -> dict:
    geometry = ee.Geometry(geometry_dict)
    image = ee.Image(COLLECTION)
    pixel_ha = ee.Image.pixelArea().divide(10_000)

    values = (
        image.select("treecover2000")
        .addBands(image.select("loss").multiply(pixel_ha).rename("loss_area_ha"))
        .addBands(image.select("gain").multiply(pixel_ha).rename("gain_area_ha"))
        .reduceRegion(
            reducer=ee.Reducer.mean(),
            geometry=geometry,
            scale=scale,
            maxPixels=50_000_000,
        )
        .getInfo()
    )

    # Sums for loss/gain need a separate reducer because mean is wrong for area.
    areas = (
        image.select("loss")
        .multiply(pixel_ha)
        .rename("loss_area_ha")
        .addBands(image.select("gain").multiply(pixel_ha).rename("gain_area_ha"))
        .reduceRegion(
            reducer=ee.Reducer.sum(),
            geometry=geometry,
            scale=scale,
            maxPixels=50_000_000,
        )
        .getInfo()
    )

    histogram = (
        image.select("lossyear")
        .reduceRegion(
            reducer=ee.Reducer.frequencyHistogram(),
            geometry=geometry,
            scale=scale,
            maxPixels=50_000_000,
        )
        .getInfo()
        .get("lossyear")
        or {}
    )

    events = []
    for key, count in histogram.items():
        try:
            year = FIRST_LOSS_YEAR + int(key) - 1
            pixels = float(count)
        except (TypeError, ValueError):
            continue
        if pixels <= 0:
            continue
        events.append({"year": year, "area_ha": round(pixels * 0.09, 2)})
    events.sort(key=lambda item: item["year"])

    treecover = safe_number(values.get("treecover2000"))
    return {
        "available": treecover is not None,
        "treecover_2000_fraction": round(treecover / 100, 4) if treecover is not None else None,
        "loss_area_ha": safe_number(areas.get("loss_area_ha")),
        "gain_area_ha": safe_number(areas.get("gain_area_ha")),
        "loss_events": events[-12:],
        "note": (
            "Hansen tree cover for 2000 and annual forest loss at 30 m. Historical context "
            "only; it is not a current land-cover map and does not prove illegal clearing."
        ),
    }
