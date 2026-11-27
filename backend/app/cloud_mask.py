"""Sentinel-2 quality masking.

SCL classes kept: 4 vegetation, 5 soil, 6 water, 7 clear/unclassified.
Classes excluded: 1 saturated/defective, 2 dark area pixels, 3 cloud shadows,
8 cloud medium probability, 9 cloud high probability, 10 thin cirrus,
11 snow/ice. This removes cloud and shadow contaminated observations before
any median composite or index is calculated.
"""

from __future__ import annotations

from typing import Any

CLEAR_SCL_CLASSES = (4, 5, 6, 7)
MASK_DESCRIPTION = (
    "Sentinel-2 Level-2A SCL mask: only classes 4 (vegetation), 5 (soil), "
    "6 (water) and 7 (clear) are retained. Cloud shadows, clouds, cirrus, "
    "snow/ice and defective pixels are removed before compositing."
)


def clear_mask(ee: Any, image: Any) -> Any:
    scl = image.select("SCL")
    mask = scl.eq(CLEAR_SCL_CLASSES[0])
    for value in CLEAR_SCL_CLASSES[1:]:
        mask = mask.Or(scl.eq(value))
    return mask.rename("clear")


def apply_cloud_mask(ee: Any, image: Any) -> Any:
    return image.updateMask(clear_mask(ee, image))
