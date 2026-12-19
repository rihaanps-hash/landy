"""Date and season helpers.

The dashboard compares like-with-like: the months selected in the current
period are compared with the same months in earlier years.
"""

from __future__ import annotations

from datetime import date, timedelta

SENTINEL_START = date(2017, 1, 1)  # Sentinel-2A SR harmonized record starts in 2017


def parse_iso_date(value: str) -> date:
    try:
        return date.fromisoformat(value.strip()[:10])
    except (AttributeError, ValueError) as exc:
        raise ValueError(f"Expected a date in YYYY-MM-DD form, got {value!r}") from exc


def month_start(year: int, month: int) -> date:
    return date(year, month, 1)


def next_month_start(year: int, month: int) -> date:
    return date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)


def months_in_range(start: date, end: date) -> list[int]:
    """Return the distinct calendar months covered by a date range."""
    months: list[int] = []
    cursor = month_start(start.year, start.month)
    last = month_start(end.year, end.month)
    while cursor <= last:
        if cursor.month not in months:
            months.append(cursor.month)
        cursor = next_month_start(cursor.year, cursor.month)
    return sorted(months)


def season_months(start: date, end: date) -> list[tuple[int, int]]:
    """All (year, month) pairs whose monthly window intersects the range."""
    result: list[tuple[int, int]] = []
    cursor = month_start(start.year, start.month)
    last = month_start(end.year, end.month)
    while cursor <= last:
        result.append((cursor.year, cursor.month))
        cursor = next_month_start(cursor.year, cursor.month)
    return result


def compare_months(
    start: date, end: date, max_previous_years: int | None = None
) -> list[tuple[int, int]]:
    """Same calendar months across earlier years with Sentinel-2 coverage.

    ``max_previous_years`` keeps the comparison window short for large areas,
    where a long history would exceed serverless time limits.
    """
    wanted = months_in_range(start, end)
    today = date.today()
    earliest = SENTINEL_START.year
    first: tuple[int, int] | None = None
    if max_previous_years is not None:
        # Count back from the first month of the season, not from January, so a
        # range that crosses New Year does not pick up part of an older season.
        first = (start.year - max(0, max_previous_years), start.month)
        earliest = max(earliest, first[0])
    result: list[tuple[int, int]] = []
    for year in range(earliest, today.year + 1):
        for month in wanted:
            if first is not None and (year, month) < first:
                continue
            if date(year, month, 1) <= month_start(today.year, today.month):
                result.append((year, month))
    return result


def is_partial_month(year: int, month: int, end: date) -> bool:
    """True when the requested range ends before the end of that month."""
    last_day = next_month_start(year, month) - timedelta(days=1)
    return end < last_day


def clamp_range(start: date, end: date) -> tuple[date, date, list[str]]:
    """Clamp to available history and today, returning readable notes."""
    notes: list[str] = []
    if start < SENTINEL_START:
        start = SENTINEL_START
        notes.append("Start date was clamped to 2017-01-01, the start of the Sentinel-2 record used here.")
    today = date.today()
    if end > today:
        end = today
        notes.append("End date was clamped to today; no future observations exist yet.")
    if end < start:
        raise ValueError("End date must be on or after the start date.")
    if (end - start).days < 27:
        notes.append("The selected window is shorter than one month; monthly medians may be sparse.")
    return start, end, notes


def iso(value: date) -> str:
    return value.isoformat()
