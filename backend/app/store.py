"""Local SQLite persistence for parcels, notebooks, photos, soil, reports and restoration.

Nothing in this store is sent anywhere. The database and uploaded photos live
under ``backend/data`` which is git-ignored. This lets personal features work
even when Earth Engine is not configured.
"""

from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from .config import settings
from .errors import NotFoundError, UploadError

_LOCK = threading.Lock()
_INITIALISED = False

SCHEMA = """
CREATE TABLE IF NOT EXISTS parcels (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    geometry TEXT NOT NULL,
    area_ha REAL,
    centroid_lat REAL,
    centroid_lon REAL,
    notes TEXT DEFAULT '',
    source TEXT DEFAULT 'drawn',
    last_image_date TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS soil_entries (
    id TEXT PRIMARY KEY,
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    source TEXT NOT NULL,
    entry_date TEXT,
    values_json TEXT NOT NULL,
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notebook_entries (
    id TEXT PRIMARY KEY,
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    entry_date TEXT NOT NULL,
    kind TEXT DEFAULT 'field_check',
    note TEXT NOT NULL,
    alert_ref TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS photos (
    id TEXT PRIMARY KEY,
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    entry_id TEXT,
    kind TEXT DEFAULT 'field_check',
    filename TEXT NOT NULL,
    original_name TEXT,
    mime TEXT NOT NULL,
    caption TEXT DEFAULT '',
    taken_date TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS restoration_actions (
    id TEXT PRIMARY KEY,
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    action_type TEXT DEFAULT 'tree_planting',
    start_date TEXT NOT NULL,
    target TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    status TEXT DEFAULT 'active',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS restoration_entries (
    id TEXT PRIMARY KEY,
    action_id TEXT NOT NULL REFERENCES restoration_actions(id) ON DELETE CASCADE,
    entry_date TEXT NOT NULL,
    note TEXT NOT NULL,
    photo_id TEXT,
    created_at TEXT NOT NULL
);
"""


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def new_id() -> str:
    return uuid.uuid4().hex


def _ensure_dirs() -> None:
    Path(settings.data_dir).mkdir(parents=True, exist_ok=True)
    Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    _ensure_dirs()
    connection = sqlite3.connect(settings.db_path)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def init_db() -> None:
    global _INITIALISED
    if _INITIALISED:
        return
    with _LOCK:
        if _INITIALISED:
            return
        with connect() as connection:
            connection.executescript(SCHEMA)
        _INITIALISED = True


# --------------------------------------------------------------------------- #
# parcels
# --------------------------------------------------------------------------- #
def _parcel_row(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "geometry": json.loads(row["geometry"]),
        "area_ha": row["area_ha"],
        "centroid": {"lat": row["centroid_lat"], "lon": row["centroid_lon"]},
        "notes": row["notes"] or "",
        "source": row["source"] or "drawn",
        "last_image_date": row["last_image_date"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def create_parcel(
    name: str,
    geometry: dict,
    area_ha: float | None,
    centroid: tuple[float, float] | None,
    notes: str = "",
    source: str = "drawn",
    parcel_id: str | None = None,
) -> dict:
    init_db()
    parcel_id = parcel_id or new_id()
    timestamp = now_iso()
    lat, lon = centroid if centroid else (None, None)
    with connect() as connection:
        connection.execute(
            "INSERT INTO parcels (id, name, geometry, area_ha, centroid_lat, centroid_lon, notes, source, created_at, updated_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                parcel_id,
                name,
                json.dumps(geometry),
                area_ha,
                lat,
                lon,
                notes,
                source,
                timestamp,
                timestamp,
            ),
        )
    return get_parcel(parcel_id)


def seed_parcel_once(
    parcel_id: str,
    name: str,
    geometry: dict,
    area_ha: float,
    centroid: tuple[float, float],
    notes: str,
) -> None:
    """Add a built-in sample parcel once per database, so a deleted sample stays deleted."""
    init_db()
    lat, lon = centroid
    timestamp = now_iso()
    with connect() as connection:
        connection.execute("CREATE TABLE IF NOT EXISTS seeded_parcels (id TEXT PRIMARY KEY)")
        marked = connection.execute("INSERT OR IGNORE INTO seeded_parcels (id) VALUES (?)", (parcel_id,))
        if marked.rowcount == 0:
            return
        connection.execute(
            "INSERT OR IGNORE INTO parcels (id, name, geometry, area_ha, centroid_lat, centroid_lon, notes, source, created_at, updated_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, 'sample', ?, ?)",
            (parcel_id, name, json.dumps(geometry), area_ha, lat, lon, notes, timestamp, timestamp),
        )


def list_parcels() -> list[dict]:
    init_db()
    with connect() as connection:
        rows = connection.execute("SELECT * FROM parcels ORDER BY created_at DESC").fetchall()
    return [_parcel_row(row) for row in rows]


def get_parcel(parcel_id: str) -> dict:
    init_db()
    with connect() as connection:
        row = connection.execute("SELECT * FROM parcels WHERE id = ?", (parcel_id,)).fetchone()
    if not row:
        raise NotFoundError(f"Parcel {parcel_id!r} was not found.")
    return _parcel_row(row)


def update_parcel(parcel_id: str, fields: dict[str, Any]) -> dict:
    init_db()
    get_parcel(parcel_id)
    allowed = {"name", "geometry", "area_ha", "notes", "last_image_date", "centroid"}
    assignments: list[str] = []
    values: list[Any] = []
    for key, value in fields.items():
        if key not in allowed:
            continue
        if key == "geometry":
            value = json.dumps(value)
        if key == "centroid":
            lat, lon = value
            assignments.extend(["centroid_lat = ?", "centroid_lon = ?"])
            values.extend([lat, lon])
            continue
        assignments.append(f"{key} = ?")
        values.append(value)
    if not assignments:
        return get_parcel(parcel_id)
    assignments.append("updated_at = ?")
    values.append(now_iso())
    values.append(parcel_id)
    with connect() as connection:
        connection.execute(f"UPDATE parcels SET {', '.join(assignments)} WHERE id = ?", values)
    return get_parcel(parcel_id)


def touch_last_image(parcel_id: str, image_date: str | None) -> tuple[str | None, bool]:
    """Record the newest seen image date; return (previous, is_new)."""
    parcel = get_parcel(parcel_id)
    previous = parcel.get("last_image_date")
    is_new = bool(image_date and (previous is None or image_date > previous))
    if image_date and image_date != previous:
        update_parcel(parcel_id, {"last_image_date": image_date})
    return previous, is_new


def delete_parcel(parcel_id: str) -> None:
    init_db()
    with connect() as connection:
        photos = connection.execute("SELECT filename FROM photos WHERE parcel_id = ?", (parcel_id,)).fetchall()
        connection.execute("DELETE FROM parcels WHERE id = ?", (parcel_id,))
    for photo in photos:
        _remove_upload(photo["filename"])


# --------------------------------------------------------------------------- #
# notebook
# --------------------------------------------------------------------------- #
def _notebook_row(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "parcel_id": row["parcel_id"],
        "entry_date": row["entry_date"],
        "kind": row["kind"],
        "note": row["note"],
        "alert_ref": row["alert_ref"],
        "created_at": row["created_at"],
    }


def add_notebook_entry(
    parcel_id: str, entry_date: str, note: str, kind: str = "field_check", alert_ref: str | None = None
) -> dict:
    init_db()
    get_parcel(parcel_id)
    entry_id = new_id()
    created = now_iso()
    with connect() as connection:
        connection.execute(
            "INSERT INTO notebook_entries (id, parcel_id, entry_date, kind, note, alert_ref, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (entry_id, parcel_id, entry_date, kind, note, alert_ref, created),
        )
    return {
        "id": entry_id,
        "parcel_id": parcel_id,
        "entry_date": entry_date,
        "kind": kind,
        "note": note,
        "alert_ref": alert_ref,
        "created_at": created,
    }


def list_notebook(parcel_id: str) -> list[dict]:
    init_db()
    get_parcel(parcel_id)
    with connect() as connection:
        rows = connection.execute(
            "SELECT * FROM notebook_entries WHERE parcel_id = ? ORDER BY entry_date DESC, created_at DESC",
            (parcel_id,),
        ).fetchall()
    return [_notebook_row(row) for row in rows]


def delete_notebook_entry(entry_id: str) -> None:
    init_db()
    with connect() as connection:
        connection.execute("DELETE FROM notebook_entries WHERE id = ?", (entry_id,))


# --------------------------------------------------------------------------- #
# photos
# --------------------------------------------------------------------------- #
def _photo_row(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "parcel_id": row["parcel_id"],
        "entry_id": row["entry_id"],
        "kind": row["kind"],
        "filename": row["filename"],
        "original_name": row["original_name"],
        "mime": row["mime"],
        "caption": row["caption"],
        "taken_date": row["taken_date"],
        "created_at": row["created_at"],
        "url": f"/api/uploads/{row['filename']}",
    }


def _extension_for(mime: str) -> str:
    return {
        "image/jpeg": ".jpg",
        "image/jpg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
    }.get(mime.lower(), "")


def add_photo(
    parcel_id: str,
    content: bytes,
    mime: str,
    original_name: str = "",
    caption: str = "",
    taken_date: str | None = None,
    entry_id: str | None = None,
    kind: str = "field_check",
) -> dict:
    init_db()
    get_parcel(parcel_id)
    extension = _extension_for(mime)
    if not extension:
        raise UploadError("Photos must be JPEG, PNG or WebP images.")
    if not content:
        raise UploadError("The uploaded photo was empty.")
    if len(content) > settings.max_upload_bytes:
        raise UploadError(
            f"Photo is larger than the {settings.max_upload_bytes // 1_000_000} MB local limit."
        )
    photo_id = new_id()
    filename = f"{photo_id}{extension}"
    _ensure_dirs()
    (Path(settings.upload_dir) / filename).write_bytes(content)
    created = now_iso()
    with connect() as connection:
        connection.execute(
            "INSERT INTO photos (id, parcel_id, entry_id, kind, filename, original_name, mime, caption, taken_date, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                photo_id,
                parcel_id,
                entry_id,
                kind,
                filename,
                original_name,
                mime,
                caption,
                taken_date or created[:10],
                created,
            ),
        )
    return get_photo(photo_id)


def get_photo(photo_id: str) -> dict:
    init_db()
    with connect() as connection:
        row = connection.execute("SELECT * FROM photos WHERE id = ?", (photo_id,)).fetchone()
    if not row:
        raise NotFoundError(f"Photo {photo_id!r} was not found.")
    return _photo_row(row)


def list_photos(parcel_id: str) -> list[dict]:
    init_db()
    get_parcel(parcel_id)
    with connect() as connection:
        rows = connection.execute(
            "SELECT * FROM photos WHERE parcel_id = ? ORDER BY COALESCE(taken_date, created_at) DESC",
            (parcel_id,),
        ).fetchall()
    return [_photo_row(row) for row in rows]


def delete_photo(photo_id: str) -> None:
    init_db()
    try:
        photo = get_photo(photo_id)
    except NotFoundError:
        return
    with connect() as connection:
        connection.execute("DELETE FROM photos WHERE id = ?", (photo_id,))
    _remove_upload(photo["filename"])


def _remove_upload(filename: str) -> None:
    path = Path(settings.upload_dir) / filename
    try:
        path.unlink(missing_ok=True)
    except OSError:
        pass


# --------------------------------------------------------------------------- #
# soil entries
# --------------------------------------------------------------------------- #
def _soil_row(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "parcel_id": row["parcel_id"],
        "source": row["source"],
        "entry_date": row["entry_date"],
        "values": json.loads(row["values_json"]),
        "notes": row["notes"] or "",
        "created_at": row["created_at"],
    }


def add_soil_entry(
    parcel_id: str, source: str, values: dict, entry_date: str | None = None, notes: str = ""
) -> dict:
    init_db()
    get_parcel(parcel_id)
    entry_id = new_id()
    created = now_iso()
    with connect() as connection:
        connection.execute(
            "INSERT INTO soil_entries (id, parcel_id, source, entry_date, values_json, notes, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (entry_id, parcel_id, source, entry_date or created[:10], json.dumps(values), notes, created),
        )
    return {
        "id": entry_id,
        "parcel_id": parcel_id,
        "source": source,
        "entry_date": entry_date or created[:10],
        "values": values,
        "notes": notes,
        "created_at": created,
    }


def list_soil(parcel_id: str) -> list[dict]:
    init_db()
    get_parcel(parcel_id)
    with connect() as connection:
        rows = connection.execute(
            "SELECT * FROM soil_entries WHERE parcel_id = ? ORDER BY entry_date DESC, created_at DESC",
            (parcel_id,),
        ).fetchall()
    return [_soil_row(row) for row in rows]


def delete_soil_entry(entry_id: str) -> None:
    init_db()
    with connect() as connection:
        connection.execute("DELETE FROM soil_entries WHERE id = ?", (entry_id,))


# --------------------------------------------------------------------------- #
# reports
# --------------------------------------------------------------------------- #
def _report_row(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "parcel_id": row["parcel_id"],
        "token": row["token"],
        "title": row["title"],
        "payload": json.loads(row["payload_json"]),
        "created_at": row["created_at"],
    }


def create_report(parcel_id: str, title: str, payload: dict, token: str) -> dict:
    init_db()
    get_parcel(parcel_id)
    report_id = new_id()
    created = now_iso()
    with connect() as connection:
        connection.execute(
            "INSERT INTO reports (id, parcel_id, token, title, payload_json, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (report_id, parcel_id, token, title, json.dumps(payload), created),
        )
    return get_report_by_token(token)


def list_reports(parcel_id: str) -> list[dict]:
    init_db()
    get_parcel(parcel_id)
    with connect() as connection:
        rows = connection.execute(
            "SELECT * FROM reports WHERE parcel_id = ? ORDER BY created_at DESC", (parcel_id,)
        ).fetchall()
    return [_report_row(row) for row in rows]


def get_report_by_token(token: str) -> dict:
    init_db()
    with connect() as connection:
        row = connection.execute("SELECT * FROM reports WHERE token = ?", (token,)).fetchone()
    if not row:
        raise NotFoundError("That shared report link is not valid on this local instance.")
    return _report_row(row)


def delete_report(report_id: str) -> None:
    init_db()
    with connect() as connection:
        connection.execute("DELETE FROM reports WHERE id = ?", (report_id,))


# --------------------------------------------------------------------------- #
# restoration
# --------------------------------------------------------------------------- #
def _restoration_entry_row(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "action_id": row["action_id"],
        "entry_date": row["entry_date"],
        "note": row["note"],
        "photo_id": row["photo_id"],
        "created_at": row["created_at"],
    }


def create_restoration_action(
    parcel_id: str,
    title: str,
    action_type: str,
    start_date: str,
    target: str = "",
    notes: str = "",
) -> dict:
    init_db()
    get_parcel(parcel_id)
    action_id = new_id()
    created = now_iso()
    with connect() as connection:
        connection.execute(
            "INSERT INTO restoration_actions (id, parcel_id, title, action_type, start_date, target, notes, status, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)",
            (action_id, parcel_id, title, action_type, start_date, target, notes, created),
        )
    return get_restoration_action(action_id)


def get_restoration_action(action_id: str) -> dict:
    init_db()
    with connect() as connection:
        row = connection.execute(
            "SELECT * FROM restoration_actions WHERE id = ?", (action_id,)
        ).fetchone()
        if not row:
            raise NotFoundError(f"Restoration action {action_id!r} was not found.")
        entries = connection.execute(
            "SELECT * FROM restoration_entries WHERE action_id = ? ORDER BY entry_date DESC, created_at DESC",
            (action_id,),
        ).fetchall()
    return {
        "id": row["id"],
        "parcel_id": row["parcel_id"],
        "title": row["title"],
        "action_type": row["action_type"],
        "start_date": row["start_date"],
        "target": row["target"] or "",
        "notes": row["notes"] or "",
        "status": row["status"],
        "created_at": row["created_at"],
        "entries": [_restoration_entry_row(entry) for entry in entries],
    }


def list_restoration(parcel_id: str) -> list[dict]:
    init_db()
    get_parcel(parcel_id)
    with connect() as connection:
        rows = connection.execute(
            "SELECT id FROM restoration_actions WHERE parcel_id = ? ORDER BY start_date DESC, created_at DESC",
            (parcel_id,),
        ).fetchall()
    return [get_restoration_action(row["id"]) for row in rows]


def add_restoration_entry(
    action_id: str, entry_date: str, note: str, photo_id: str | None = None
) -> dict:
    init_db()
    get_restoration_action(action_id)
    entry_id = new_id()
    created = now_iso()
    with connect() as connection:
        connection.execute(
            "INSERT INTO restoration_entries (id, action_id, entry_date, note, photo_id, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (entry_id, action_id, entry_date, note, photo_id, created),
        )
    return {
        "id": entry_id,
        "action_id": action_id,
        "entry_date": entry_date,
        "note": note,
        "photo_id": photo_id,
        "created_at": created,
    }


def delete_restoration_action(action_id: str) -> None:
    init_db()
    with connect() as connection:
        connection.execute("DELETE FROM restoration_actions WHERE id = ?", (action_id,))
