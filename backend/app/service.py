"""Application services: live analysis with a clearly labelled sample fallback."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from time import perf_counter
from typing import Any

from . import analysis, monitoring, sample, store
from .config import settings
from .dates import clamp_range, iso, parse_iso_date
from .ee_client import initialize
from .errors import EarthEngineSetupError, LandyError
from .geo import validate_geometry


def _read_range(start_value: str, end_value: str) -> tuple[date, date]:
    try:
        requested_start = parse_iso_date(start_value)
        requested_end = parse_iso_date(end_value)
    except ValueError as exc:
        raise LandyError(str(exc)) from exc
    start, end, _ = clamp_range(requested_start, requested_end)
    return start, end


def _apply_new_imagery(result: dict, parcel: dict | None, persist: bool, owner_id: str | None = None) -> None:
    section = result.get("imagery") or {}
    latest_observation = (result.get("measured") or {}).get("latest_observation") or {}
    latest = section.get("latest_date") or latest_observation.get("date")
    previous = parcel.get("last_image_date") if parcel else None

    if not latest:
        note = "No clear observation date was available for this period."
        is_new = False
    elif not previous:
        note = f"First clear observation recorded for this parcel: {latest}."
        is_new = True
    elif latest > previous:
        note = f"New clear imagery since the last check: {latest} (previously {previous})."
        is_new = True
    else:
        note = (
            f"No new clear imagery since the last check ({previous}). The latest available "
            f"clear observation is {latest}."
        )
        is_new = False

    result["new_imagery"] = {
        "is_new": is_new,
        "previous_image_date": previous,
        "latest_date": latest,
        "checked_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "note": note,
        "sample": bool(result.get("sample")),
    }
    if section:
        section["is_new_since"] = is_new
        section["previous_image_date"] = previous

    if persist and parcel and latest and owner_id:
        try:
            store.touch_last_image(parcel["id"], owner_id, latest)
        except Exception:
            pass


def analyze_area(
    geometry: Any,
    start_value: str,
    end_value: str,
    area_name: str = "",
    parcel: dict | None = None,
    persist_new_image: bool = True,
    owner_id: str | None = None,
) -> dict:
    """Run a live analysis when Earth Engine is ready, otherwise sample mode."""
    geometry = validate_geometry(geometry)
    start, end = _read_range(start_value, end_value)

    ee = None
    started = perf_counter()
    try:
        ee = initialize()
    except EarthEngineSetupError:
        ee = None
    print(f"LANDY_TIMING service.initialize {perf_counter() - started:.1f}s", flush=True)

    if ee is not None:
        started = perf_counter()
        result = analysis.run_analysis(geometry, iso(start), iso(end), area_name)
        print(f"LANDY_TIMING service.run_analysis {perf_counter() - started:.1f}s", flush=True)
        result["mode"] = "live"
        result["sample"] = False
        result["sample_notice"] = None
        scale = int((result.get("area") or {}).get("sampling_scale_m") or 30)
        area_ha = float((result.get("area") or {}).get("area_ha") or 0)
        started = perf_counter()
        monitoring.attach(
            ee,
            geometry,
            start,
            end,
            scale,
            result,
            scan_mode=area_ha >= settings.large_area_threshold_ha,
        )
        print(f"LANDY_TIMING service.monitoring {perf_counter() - started:.1f}s", flush=True)
    else:
        last_seen = parcel.get("last_image_date") if parcel else None
        result = sample.build_sample_monitor(geometry, start, end, area_name, last_seen)

    started = perf_counter()
    _apply_new_imagery(result, parcel, persist=ee is not None and persist_new_image, owner_id=owner_id)
    result["generated_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    result["parcel_id"] = parcel.get("id") if parcel else None
    print(f"LANDY_TIMING service.finalize {perf_counter() - started:.1f}s", flush=True)
    return result


def monitor_parcel(
    parcel_id: str,
    start_value: str,
    end_value: str,
    owner_id: str | None = None,
    persist_new_image: bool = True,
    sample: bool = False,
) -> dict:
    parcel = store.get_sample_parcel(parcel_id) if sample else store.get_parcel(parcel_id, owner_id)
    result = analyze_area(
        parcel["geometry"],
        start_value,
        end_value,
        area_name=parcel["name"],
        parcel=parcel,
        persist_new_image=(persist_new_image and not sample),
        owner_id=owner_id,
    )
    # refresh parcel (last_image_date may have changed)
    result["parcel"] = store.get_sample_parcel(parcel_id) if sample else store.get_parcel(parcel_id, owner_id)
    return result


def default_range() -> tuple[str, str]:
    """The previous twelve months, used when a monitor request omits dates."""
    end = date.today()
    start = end - timedelta(days=365)
    return iso(start), iso(end)
