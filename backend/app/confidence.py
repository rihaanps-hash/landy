"""Transparent, non-statistical data-confidence rules.

This is a data-quality indicator for how much clear imagery supports a result.
It is not a model accuracy score, a probability, or a validation result.
"""

from __future__ import annotations


def imagery_confidence(
    observations: int,
    valid_fraction: float | None,
    coverage_ratio: float | None = None,
) -> dict:
    """Return a label, a 0-1 score and a plain-language basis.

    Rules (prototype heuristics, shown in the UI):
      * none     - no usable observations
      * low      - 1 observation, or mean valid fraction below 0.40
      * medium   - 2-5 observations, or coverage below 0.50
      * high     - 6+ observations and coverage/valid fraction healthy
    """
    coverage = 1.0 if coverage_ratio is None else max(0.0, min(1.0, coverage_ratio))
    fraction = None if valid_fraction is None else max(0.0, min(1.0, valid_fraction))

    if observations <= 0:
        return {
            "label": "none",
            "score": 0.0,
            "basis": "No clear observation met the cloud/data-quality threshold for this period.",
        }

    parts = [f"{observations} usable observation(s)"]
    if fraction is not None:
        parts.append(f"mean usable-pixel fraction {fraction:.2f}")
    if coverage_ratio is not None:
        parts.append(f"{coverage:.0%} of the requested period covered")

    if observations == 1 or (fraction is not None and fraction < 0.40):
        label, score = "low", 0.3
    elif observations < 6 or coverage < 0.50 or (fraction is not None and fraction < 0.60):
        label, score = "medium", 0.6
    else:
        label, score = "high", 0.9

    return {
        "label": label,
        "score": score,
        "basis": "Imagery confidence from " + ", ".join(parts) + ". Data-coverage indicator, not a model accuracy.",
    }


def observation_quality(valid_fraction: float | None, cloudy: float | None) -> str:
    """Short human-readable quality note for one image."""
    bits: list[str] = []
    if valid_fraction is not None:
        bits.append(f"{valid_fraction:.0%} usable pixels")
    if cloudy is not None:
        bits.append(f"{cloudy:.0f}% scene cloud")
    return " · ".join(bits) if bits else "quality not reported"
