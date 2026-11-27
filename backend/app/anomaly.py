"""Experimental unsupervised anomaly signal.

This is deliberately separated from the measured indicators. It uses only real
values calculated from Sentinel-2 and CHIRPS. There are no training labels,
accuracy claims, probabilities or validation results, and the output is never
a land-degradation diagnosis.
"""

from __future__ import annotations

from typing import Any

from .config import settings

FEATURES = ["ndvi_z", "evi_z", "trend_slope", "rainfall_z", "valid_fraction"]

MODEL_NOTE = (
    "Unvalidated Isolation Forest outlier signal. It was fitted only on earlier "
    "same-season observations from this selected area, with no labelled examples "
    "and no validation for Telangana. An unusual vegetation pattern is not proof "
    "of land degradation."
)


def _slope(values: list[tuple[float, float]]) -> float | None:
    if len(values) < 3:
        return None
    xs = [item[0] for item in values]
    ys = [item[1] for item in values]
    mean_x = sum(xs) / len(xs)
    mean_y = sum(ys) / len(ys)
    denominator = sum((x - mean_x) ** 2 for x in xs)
    if denominator == 0:
        return None
    return sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys)) / denominator


def add_relative_features(
    rows: list[dict], ndvi_floor: float, rainfall_floor: float
) -> list[dict]:
    """Compare each month with earlier years of the same month only."""
    enriched: list[dict] = []
    for row in rows:
        item = dict(row)
        same_month_earlier = [
            other
            for other in rows
            if other["month"] == row["month"]
            and other["year"] < row["year"]
            and other.get("is_current") is not True
        ]
        for field, floor in (
            ("ndvi", ndvi_floor),
            ("evi", ndvi_floor),
            ("rainfall_mm", rainfall_floor),
        ):
            values = [
                float(other[field])
                for other in same_month_earlier
                if other.get(field) is not None
            ]
            value = row.get(field)
            key = "rainfall_z" if field == "rainfall_mm" else f"{field}_z"
            if value is None or len(values) < 3:
                item[key] = None
            else:
                mean = sum(values) / len(values)
                spread = (sum((v - mean) ** 2 for v in values) / len(values)) ** 0.5
                item[key] = round((float(value) - mean) / max(spread, floor), 3)
                item[f"{field}_baseline"] = round(mean, 3)

        history = [
            (float(other["year"]), float(other["ndvi"]))
            for other in same_month_earlier
            if other.get("ndvi") is not None
        ]
        slope = _slope(history)
        item["trend_slope"] = round(slope, 4) if slope is not None else None
        enriched.append(item)
    return enriched


def evaluate(rows: list[dict]) -> dict:
    """Fit on historical same-season months, then score current-season months."""
    result: dict[str, Any] = {
        "label": "Insufficient data",
        "level": "insufficient",
        "model": "Isolation Forest (unsupervised, unvalidated)",
        "note": MODEL_NOTE,
        "features": FEATURES,
        "historical_rows": 0,
        "current_rows": 0,
        "explanation": "",
    }
    historical = [
        row
        for row in rows
        if not row.get("is_current") and all(row.get(feature) is not None for feature in FEATURES)
    ]
    current = [
        row
        for row in rows
        if row.get("is_current") and all(row.get(feature) is not None for feature in FEATURES)
    ]
    result["historical_rows"] = len(historical)
    result["current_rows"] = len(current)

    if len(historical) < settings.min_valid_observations:
        result["explanation"] = (
            f"Only {len(historical)} earlier same-season months had all real features available; "
            f"at least {settings.min_valid_observations} are required before an experimental "
            "signal is calculated."
        )
        return result
    if len(current) < 2:
        result["explanation"] = (
            f"Only {len(current)} current-season months had complete, clear observations; at "
            "least two are required for an experimental signal."
        )
        return result

    try:
        import numpy as np  # type: ignore[import-not-found]
        from sklearn.ensemble import IsolationForest  # type: ignore[import-not-found]
    except ImportError as exc:
        result["explanation"] = (
            "The anomaly model dependencies (numpy and scikit-learn) are not installed in "
            "this backend. No model output is shown in their place."
        )
        return result

    x_history = np.array([[float(row[feature]) for feature in FEATURES] for row in historical])
    x_current = np.array([[float(row[feature]) for feature in FEATURES] for row in current])
    model = IsolationForest(n_estimators=150, contamination="auto", random_state=7)
    model.fit(x_history)

    # Negative score_samples means more anomalous; invert so larger is unusual.
    history_scores = -model.score_samples(x_history)
    current_scores = -model.score_samples(x_current)
    thresholds = {
        "watch": round(float(np.percentile(history_scores, 75)), 4),
        "elevated": round(float(np.percentile(history_scores, 90)), 4),
    }
    mean_current = round(float(np.mean(current_scores)), 4)

    if mean_current > thresholds["elevated"]:
        level, label = "elevated", "Elevated signal"
    elif mean_current > thresholds["watch"]:
        level, label = "watch", "Watch"
    else:
        level, label = "low", "Low signal"

    result.update(
        {
            "level": level,
            "label": label,
            "mean_anomaly_score": mean_current,
            "score_direction": "higher score = more unusual relative to earlier same-season observations",
            "thresholds": thresholds,
            "threshold_note": (
                "Thresholds are the 75th and 90th percentile of this area's own historical "
                "model scores. They are prototype heuristics, not validated cut-offs."
            ),
            "explanation": (
                f"The experimental model mean score for the selected season was {mean_current}, "
                f"compared with watch/elevated heuristics of {thresholds['watch']} and "
                f"{thresholds['elevated']} from this area's own history."
            ),
        }
    )
    return result
