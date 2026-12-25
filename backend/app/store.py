"""Persistence for parcels, notebooks, photos, soil, reports and restoration.

Supports two backends behind the same functions:
- SQLite (default for local runs/tests) when SUPABASE_DB_URL is not set.
- Supabase Postgres (transaction pooler, port 6543) when SUPABASE_DB_URL is set.

Every user-owned record has an ``owner_id``. The backend checks ownership on
every read/write. Shared report links remain readable by token only.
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
from .errors import LandyError, NotFoundError, UploadError

_LOCK = threading.Lock()
_INITIALISED = False

SAMPLE_OWNER = "__sample__"

SCHEMA_SQLITE = """
CREATE TABLE IF NOT EXISTS parcels (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT '',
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
    owner_id TEXT NOT NULL DEFAULT '',
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    source TEXT NOT NULL,
    entry_date TEXT,
    values_json TEXT NOT NULL,
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notebook_entries (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT '',
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    entry_date TEXT NOT NULL,
    kind TEXT NOT NULL,
    note TEXT NOT NULL,
    alert_ref TEXT,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS photos (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT '',
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    entry_id TEXT REFERENCES notebook_entries(id) ON DELETE SET NULL,
    kind TEXT NOT NULL,
    filename TEXT NOT NULL,
    original_name TEXT,
    mime TEXT NOT NULL,
    caption TEXT DEFAULT '',
    taken_date TEXT,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT '',
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS restoration_actions (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT '',
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    action_type TEXT NOT NULL,
    start_date TEXT NOT NULL,
    target TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    status TEXT DEFAULT 'active',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS restoration_entries (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT '',
    action_id TEXT NOT NULL REFERENCES restoration_actions(id) ON DELETE CASCADE,
    entry_date TEXT NOT NULL,
    note TEXT NOT NULL,
    photo_id TEXT REFERENCES photos(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
);
"""

SCHEMA_POSTGRES = """
CREATE TABLE IF NOT EXISTS parcels (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    geometry TEXT NOT NULL,
    area_ha DOUBLE PRECISION,
    centroid_lat DOUBLE PRECISION,
    centroid_lon DOUBLE PRECISION,
    notes TEXT DEFAULT '',
    source TEXT DEFAULT 'drawn',
    last_image_date TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS soil_entries (
    id TEXT PRIMARY KEY, owner_id TEXT NOT NULL DEFAULT '',
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    source TEXT NOT NULL, entry_date TEXT, values_json TEXT NOT NULL,
    notes TEXT DEFAULT '', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notebook_entries (
    id TEXT PRIMARY KEY, owner_id TEXT NOT NULL DEFAULT '',
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    entry_date TEXT NOT NULL, kind TEXT NOT NULL, note TEXT NOT NULL,
    alert_ref TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS photos (
    id TEXT PRIMARY KEY, owner_id TEXT NOT NULL DEFAULT '',
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    entry_id TEXT REFERENCES notebook_entries(id) ON DELETE SET NULL,
    kind TEXT NOT NULL, filename TEXT NOT NULL, original_name TEXT,
    mime TEXT NOT NULL, caption TEXT DEFAULT '', taken_date TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY, owner_id TEXT NOT NULL DEFAULT '',
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
    payload_json TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS restoration_actions (
    id TEXT PRIMARY KEY, owner_id TEXT NOT NULL DEFAULT '',
    parcel_id TEXT NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
    title TEXT NOT NULL, action_type TEXT NOT NULL, start_date TEXT NOT NULL,
    target TEXT DEFAULT '', notes TEXT DEFAULT '', status TEXT DEFAULT 'active',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS restoration_entries (
    id TEXT PRIMARY KEY, owner_id TEXT NOT NULL DEFAULT '',
    action_id TEXT NOT NULL REFERENCES restoration_actions(id) ON DELETE CASCADE,
    entry_date TEXT NOT NULL, note TEXT NOT NULL,
    photo_id TEXT REFERENCES photos(id) ON DELETE SET NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_parcels_owner ON parcels(owner_id);
CREATE INDEX IF NOT EXISTS idx_soil_owner ON soil_entries(owner_id);
CREATE INDEX IF NOT EXISTS idx_notebook_owner ON notebook_entries(owner_id);
CREATE INDEX IF NOT EXISTS idx_photos_owner ON photos(owner_id);
CREATE INDEX IF NOT EXISTS idx_reports_owner ON reports(owner_id);
CREATE INDEX IF NOT EXISTS idx_restoration_owner ON restoration_actions(owner_id);
CREATE INDEX IF NOT EXISTS idx_restoration_entries_owner ON restoration_entries(owner_id);
"""


def using_postgres() -> bool:
    return settings.postgres_configured


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def new_id() -> str:
    return uuid.uuid4().hex


def _ensure_dirs() -> None:
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    settings.upload_dir.mkdir(parents=True, exist_ok=True)


class _Row:
    """Small dict row wrapper with sqlite3.Row-like .keys() access."""

    def __init__(self, data: dict[str, Any]):
        self._data = data

    def __getitem__(self, key: str) -> Any:
        return self._data[key]

    def get(self, key: str, default: Any = None) -> Any:
        return self._data.get(key, default)

    def keys(self):
        return self._data.keys()

    def items(self):
        return self._data.items()


class _Cursor:
    def __init__(self, cursor: Any, pg: bool):
        self._cursor = cursor
        self._pg = pg

    @property
    def rowcount(self) -> int:
        return int(getattr(self._cursor, "rowcount", -1))

    def fetchone(self):
        row = self._cursor.fetchone()
        if row is None:
            return None
        if self._pg:
            if isinstance(row, dict):
                return _Row(row)
            cols = [d.name for d in self._cursor.description]
            return _Row(dict(zip(cols, row)))
        return row

    def fetchall(self):
        rows = self._cursor.fetchall()
        if not self._pg:
            return rows
        out = []
        cols = [d.name for d in self._cursor.description] if self._cursor.description else []
        for row in rows:
            if isinstance(row, dict):
                out.append(_Row(row))
            else:
                out.append(_Row(dict(zip(cols, row))))
        return out


class _Conn:
    def __init__(self, conn: Any, pg: bool):
        self._conn = conn
        self._pg = pg

    def execute(self, sql: str, params: tuple | list = ()):
        params = tuple(params)
        if self._pg:
            sql = sql.replace("?", "%s")
            cur = self._conn.cursor()
            cur.execute(sql, params)
            return _Cursor(cur, True)
        return _Cursor(self._conn.execute(sql, params), False)

    def executescript(self, sql: str) -> None:
        if self._pg:
            cur = self._conn.cursor()
            for statement in [s.strip() for s in sql.split(";") if s.strip()]:
                cur.execute(statement)
            return
        self._conn.executescript(sql)

    def commit(self) -> None:
        self._conn.commit()


@contextmanager
def connect() -> Iterator[_Conn]:
    _ensure_dirs()
    if using_postgres():
        import psycopg
        from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

        # Transaction pooler (port 6543) does not support prepared statements.
        # Always require SSL, even if the connection string omitted sslmode.
        parts = urlsplit(settings.supabase_db_url)
        query = dict(parse_qsl(parts.query, keep_blank_values=True))
        query["sslmode"] = "require"
        db_url = urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))
        conn = psycopg.connect(db_url, connect_timeout=10, prepare_threshold=None)
        try:
            yield _Conn(conn, True)
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
    else:
        connection = sqlite3.connect(settings.db_path)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON;")
        try:
            yield _Conn(connection, False)
            connection.commit()
        finally:
            connection.close()


def _ensure_owner_column(connection: _Conn, table: str) -> None:
    # SQLite migration for existing local DBs.
    if using_postgres():
        return
    rows = connection.execute(f"PRAGMA table_info({table})").fetchall()
    names = {row["name"] for row in rows}
    if "owner_id" not in names:
        connection.execute(f"ALTER TABLE {table} ADD COLUMN owner_id TEXT NOT NULL DEFAULT ''")


def init_db() -> None:
    global _INITIALISED
    if _INITIALISED:
        return
    with _LOCK:
        if _INITIALISED:
            return
        _ensure_dirs()
        with connect() as connection:
            schema = SCHEMA_POSTGRES if using_postgres() else SCHEMA_SQLITE
            if using_postgres():
                # execute statements individually for psycopg
                for statement in [s.strip() for s in schema.split(";") if s.strip()]:
                    connection.execute(statement)
            else:
                connection.executescript(schema)
                # migrate old local DBs
                for table in [
                    "parcels", "soil_entries", "notebook_entries", "photos",
                    "reports", "restoration_actions", "restoration_entries",
                ]:
                    _ensure_owner_column(connection, table)
        _INITIALISED = True


def _require_owner(owner_id: str | None) -> str:
    owner = (owner_id or "").strip()
    if not owner:
        raise LandyError("A signed-in account is required.")
    return owner


def _parcel_row(row: Any) -> dict:
    return {
        "id": row["id"],
        "owner_id": row["owner_id"],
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


def _public_parcel(row: dict) -> dict:
    # Do not expose owner_id to the browser.
    item = dict(row)
    item.pop("owner_id", None)
    return item

def create_parcel(
    owner_id: str,
    name: str,
    geometry: dict,
    area_ha: float,
    centroid: tuple[float, float],
    notes: str = '',
    source: str = 'drawn',
) -> dict:
    init_db()
    owner = _require_owner(owner_id)
    parcel_id = new_id()
    now = now_iso()
    lat, lon = centroid
    with connect() as connection:
        connection.execute(
            """
            INSERT INTO parcels (
                id, owner_id, name, geometry, area_ha, centroid_lat, centroid_lon,
                notes, source, last_image_date, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
            """,
            (parcel_id, owner, name, json.dumps(geometry), area_ha, lat, lon, notes, source, now, now),
        )
    return get_parcel(parcel_id, owner)


def seed_parcel_once(
    parcel_id: str,
    name: str,
    geometry: dict,
    area_ha: float,
    centroid: tuple[float, float],
    notes: str = '',
) -> dict:
    init_db()
    lat, lon = centroid
    now = now_iso()
    with connect() as connection:
        existing = connection.execute(
            "SELECT * FROM parcels WHERE id = ? AND owner_id = ?", (parcel_id, SAMPLE_OWNER)
        ).fetchone()
        if not existing:
            connection.execute(
                """
                INSERT INTO parcels (
                    id, owner_id, name, geometry, area_ha, centroid_lat, centroid_lon,
                    notes, source, last_image_date, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
                """,
                (
                    parcel_id, SAMPLE_OWNER, name, json.dumps(geometry), area_ha, lat, lon,
                    notes, "sample", now, now,
                ),
            )
    return get_parcel(parcel_id, SAMPLE_OWNER)


def list_parcels(owner_id: str) -> list[dict]:
    init_db()
    owner = _require_owner(owner_id)
    with connect() as connection:
        rows = connection.execute(
            "SELECT * FROM parcels WHERE owner_id = ? ORDER BY updated_at DESC", (owner,)
        ).fetchall()
    return [_public_parcel(_parcel_row(row)) for row in rows]


def list_sample_parcels() -> list[dict]:
    init_db()
    with connect() as connection:
        rows = connection.execute(
            "SELECT * FROM parcels WHERE owner_id = ? ORDER BY updated_at DESC", (SAMPLE_OWNER,)
        ).fetchall()
    return [_public_parcel(_parcel_row(row)) for row in rows]


def get_parcel(parcel_id: str, owner_id: str | None = None) -> dict:
    init_db()
    with connect() as connection:
        row = connection.execute("SELECT * FROM parcels WHERE id = ?", (parcel_id,)).fetchone()
    if not row:
        raise NotFoundError(f"Parcel {parcel_id!r} was not found.")
    parcel = _parcel_row(row)
    if owner_id is not None:
        owner = _require_owner(owner_id)
        if parcel["owner_id"] != owner:
            raise NotFoundError(f"Parcel {parcel_id!r} was not found.")
    return _public_parcel(parcel)


def get_sample_parcel(parcel_id: str) -> dict:
    return get_parcel(parcel_id, SAMPLE_OWNER)


def update_parcel(parcel_id: str, owner_id: str, fields: dict[str, Any]) -> dict:
    init_db()
    owner = _require_owner(owner_id)
    get_parcel(parcel_id, owner)
    if not fields:
        return get_parcel(parcel_id, owner)
    allowed = {"name", "geometry", "area_ha", "centroid", "notes", "last_image_date"}
    unknown = set(fields) - allowed
    if unknown:
        raise LandyError(f"Unsupported parcel fields: {sorted(unknown)!r}")
    updates = dict(fields)
    if "geometry" in updates:
        updates["geometry"] = json.dumps(updates["geometry"])
    if "centroid" in updates:
        lat, lon = updates.pop("centroid")
        updates["centroid_lat"] = lat
        updates["centroid_lon"] = lon
    updates["updated_at"] = now_iso()
    assignments = ", ".join(f"{key} = ?" for key in updates)
    values = list(updates.values()) + [parcel_id, owner]
    with connect() as connection:
        connection.execute(f"UPDATE parcels SET {assignments} WHERE id = ? AND owner_id = ?", values)
    return get_parcel(parcel_id, owner)


def touch_last_image(parcel_id: str, owner_id: str, image_date: str | None) -> tuple[str | None, bool]:
    parcel = get_parcel(parcel_id, owner_id)
    previous = parcel.get("last_image_date")
    is_new = bool(image_date and (previous is None or image_date > previous))
    if image_date and image_date != previous:
        update_parcel(parcel_id, owner_id, {"last_image_date": image_date})
    return previous, is_new


def delete_parcel(parcel_id: str, owner_id: str) -> None:
    init_db()
    owner = _require_owner(owner_id)
    get_parcel(parcel_id, owner)
    with connect() as connection:
        photos = connection.execute("SELECT filename FROM photos WHERE parcel_id = ? AND owner_id = ?", (parcel_id, owner)).fetchall()
        connection.execute("DELETE FROM parcels WHERE id = ? AND owner_id = ?", (parcel_id, owner))
    for photo in photos:
        _remove_upload(photo["filename"])


def _notebook_row(row: Any) -> dict:
    return {
        "id": row["id"], "owner_id": row["owner_id"], "parcel_id": row["parcel_id"],
        "entry_date": row["entry_date"], "kind": row["kind"], "note": row["note"],
        "alert_ref": row["alert_ref"], "created_at": row["created_at"],
    }


def add_notebook_entry(owner_id: str, parcel_id: str, entry_date: str, note: str, kind: str = "field_check", alert_ref: str | None = None) -> dict:
    init_db()
    owner = _require_owner(owner_id)
    get_parcel(parcel_id, owner)
    entry_id = new_id(); created = now_iso()
    with connect() as connection:
        connection.execute(
            "INSERT INTO notebook_entries (id, owner_id, parcel_id, entry_date, kind, note, alert_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (entry_id, owner, parcel_id, entry_date, kind, note, alert_ref, created),
        )
    return {"id": entry_id, "parcel_id": parcel_id, "entry_date": entry_date, "kind": kind, "note": note, "alert_ref": alert_ref, "created_at": created}


def list_notebook(parcel_id: str, owner_id: str) -> list[dict]:
    init_db(); owner = _require_owner(owner_id); get_parcel(parcel_id, owner)
    with connect() as connection:
        rows = connection.execute(
            "SELECT * FROM notebook_entries WHERE parcel_id = ? AND owner_id = ? ORDER BY entry_date DESC, created_at DESC", (parcel_id, owner)
        ).fetchall()
    return [{k:v for k,v in _notebook_row(r).items() if k != "owner_id"} for r in rows]


def delete_notebook_entry(entry_id: str, owner_id: str) -> None:
    init_db(); owner = _require_owner(owner_id)
    with connect() as connection:
        cursor = connection.execute("DELETE FROM notebook_entries WHERE id = ? AND owner_id = ?", (entry_id, owner))
    if cursor.rowcount == 0:
        raise NotFoundError("That field note was not found.")


def _photo_row(row: Any) -> dict:
    return {
        "id": row["id"], "owner_id": row["owner_id"], "parcel_id": row["parcel_id"], "entry_id": row["entry_id"],
        "kind": row["kind"], "filename": row["filename"], "original_name": row["original_name"], "mime": row["mime"],
        "caption": row["caption"], "taken_date": row["taken_date"], "created_at": row["created_at"],
        "url": f"/api/uploads/{row['filename']}",
    }


def _extension_for(mime: str) -> str:
    return {"image/jpeg": ".jpg", "image/jpg": ".jpg", "image/png": ".png", "image/webp": ".webp"}.get(mime.lower(), "")


def add_photo(owner_id: str, parcel_id: str, content: bytes, mime: str, original_name: str = "", caption: str = "", taken_date: str | None = None, entry_id: str | None = None, kind: str = "field_check") -> dict:
    init_db(); owner = _require_owner(owner_id); get_parcel(parcel_id, owner)
    extension = _extension_for(mime)
    if not extension:
        raise UploadError("Photos must be JPEG, PNG or WebP images.")
    if not content:
        raise UploadError("The uploaded photo was empty.")
    if len(content) > settings.max_upload_bytes:
        raise UploadError(f"Photo is larger than the {settings.max_upload_bytes // 1_000_000} MB local limit.")
    photo_id = new_id(); filename = f"{photo_id}{extension}"; _ensure_dirs()
    (Path(settings.upload_dir) / filename).write_bytes(content)
    created = now_iso()
    with connect() as connection:
        connection.execute(
            "INSERT INTO photos (id, owner_id, parcel_id, entry_id, kind, filename, original_name, mime, caption, taken_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (photo_id, owner, parcel_id, entry_id, kind, filename, original_name, mime, caption, taken_date or created[:10], created),
        )
    return get_photo(photo_id, owner)


def get_photo(photo_id: str, owner_id: str | None = None) -> dict:
    init_db()
    with connect() as connection:
        row = connection.execute("SELECT * FROM photos WHERE id = ?", (photo_id,)).fetchone()
    if not row:
        raise NotFoundError(f"Photo {photo_id!r} was not found.")
    photo = _photo_row(row)
    if owner_id is not None and photo["owner_id"] != _require_owner(owner_id):
        raise NotFoundError(f"Photo {photo_id!r} was not found.")
    photo.pop("owner_id", None)
    return photo


def list_photos(parcel_id: str, owner_id: str) -> list[dict]:
    init_db(); owner = _require_owner(owner_id); get_parcel(parcel_id, owner)
    with connect() as connection:
        rows = connection.execute("SELECT * FROM photos WHERE parcel_id = ? AND owner_id = ? ORDER BY COALESCE(taken_date, created_at) DESC", (parcel_id, owner)).fetchall()
    return [{k:v for k,v in _photo_row(r).items() if k!="owner_id"} for r in rows]


def delete_photo(photo_id: str, owner_id: str) -> None:
    init_db(); owner = _require_owner(owner_id)
    with connect() as connection:
        row = connection.execute("SELECT * FROM photos WHERE id = ? AND owner_id = ?", (photo_id, owner)).fetchone()
    if not row:
        raise NotFoundError("That photo was not found.")
    photo = _photo_row(row)
    with connect() as connection:
        connection.execute("DELETE FROM photos WHERE id = ? AND owner_id = ?", (photo_id, owner))
    _remove_upload(photo["filename"])


def _remove_upload(filename: str) -> None:
    path = Path(settings.upload_dir) / filename
    try:
        path.unlink(missing_ok=True)
    except OSError:
        pass


def photo_owned_by(filename: str, owner_id: str) -> bool:
    init_db()
    owner = _require_owner(owner_id)
    with connect() as connection:
        row = connection.execute(
            "SELECT 1 FROM photos WHERE filename = ? AND owner_id = ?", (filename, owner)
        ).fetchone()
    return row is not None


def photo_in_shared_report(filename: str) -> bool:
    """True only when the photo is embedded in a stored shared-report snapshot."""
    if not filename or "/" in filename or "\\" in filename:
        return False
    init_db()
    needle = f"/api/uploads/{filename}"
    with connect() as connection:
        rows = connection.execute("SELECT payload_json FROM reports").fetchall()
    return any(needle in str(row["payload_json"]) for row in rows)

def _soil_row(row: Any) -> dict:
    return {
        "id": row["id"], "owner_id": row["owner_id"], "parcel_id": row["parcel_id"], "source": row["source"],
        "entry_date": row["entry_date"], "values": json.loads(row["values_json"]), "notes": row["notes"] or "", "created_at": row["created_at"],
    }


def add_soil_entry(owner_id: str, parcel_id: str, source: str, values: dict, entry_date: str | None = None, notes: str = "") -> dict:
    init_db(); owner = _require_owner(owner_id); get_parcel(parcel_id, owner)
    entry_id = new_id(); created = now_iso()
    with connect() as connection:
        connection.execute(
            "INSERT INTO soil_entries (id, owner_id, parcel_id, source, entry_date, values_json, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (entry_id, owner, parcel_id, source, entry_date or created[:10], json.dumps(values), notes, created),
        )
    return {"id": entry_id, "parcel_id": parcel_id, "source": source, "entry_date": entry_date or created[:10], "values": values, "notes": notes, "created_at": created}


def list_soil(parcel_id: str, owner_id: str) -> list[dict]:
    init_db(); owner = _require_owner(owner_id); get_parcel(parcel_id, owner)
    with connect() as connection:
        rows = connection.execute("SELECT * FROM soil_entries WHERE parcel_id = ? AND owner_id = ? ORDER BY entry_date DESC, created_at DESC", (parcel_id, owner)).fetchall()
    return [{k:v for k,v in _soil_row(r).items() if k!="owner_id"} for r in rows]


def delete_soil_entry(entry_id: str, owner_id: str) -> None:
    init_db(); owner = _require_owner(owner_id)
    with connect() as connection:
        cursor = connection.execute("DELETE FROM soil_entries WHERE id = ? AND owner_id = ?", (entry_id, owner))
    if cursor.rowcount == 0:
        raise NotFoundError("That soil result was not found.")


def _report_row(row: Any) -> dict:
    return {"id": row["id"], "owner_id": row["owner_id"], "parcel_id": row["parcel_id"], "token": row["token"], "title": row["title"], "payload": json.loads(row["payload_json"]), "created_at": row["created_at"]}


def create_report(owner_id: str, parcel_id: str, title: str, payload: dict, token: str) -> dict:
    init_db(); owner = _require_owner(owner_id); get_parcel(parcel_id, owner)
    report_id = new_id(); created = now_iso()
    with connect() as connection:
        connection.execute(
            "INSERT INTO reports (id, owner_id, parcel_id, token, title, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (report_id, owner, parcel_id, token, title, json.dumps(payload), created),
        )
    return get_report_by_token(token)


def list_reports(parcel_id: str, owner_id: str) -> list[dict]:
    init_db(); owner = _require_owner(owner_id); get_parcel(parcel_id, owner)
    with connect() as connection:
        rows = connection.execute("SELECT * FROM reports WHERE parcel_id = ? AND owner_id = ? ORDER BY created_at DESC", (parcel_id, owner)).fetchall()
    return [{k:v for k,v in _report_row(r).items() if k!="owner_id"} for r in rows]


def get_report_by_token(token: str) -> dict:
    init_db()
    with connect() as connection:
        row = connection.execute("SELECT * FROM reports WHERE token = ?", (token,)).fetchone()
    if not row:
        raise NotFoundError("That shared report link is not valid on this instance.")
    report = _report_row(row); report.pop("owner_id", None); return report


def delete_report(report_id: str, owner_id: str) -> None:
    init_db(); owner = _require_owner(owner_id)
    with connect() as connection:
        cursor = connection.execute("DELETE FROM reports WHERE id = ? AND owner_id = ?", (report_id, owner))
    if cursor.rowcount == 0:
        raise NotFoundError("That shared report was not found.")


def _restoration_entry_row(row: Any) -> dict:
    return {"id": row["id"], "owner_id": row["owner_id"], "action_id": row["action_id"], "entry_date": row["entry_date"], "note": row["note"], "photo_id": row["photo_id"], "created_at": row["created_at"]}


def create_restoration_action(owner_id: str, parcel_id: str, title: str, action_type: str, start_date: str, target: str = "", notes: str = "") -> dict:
    init_db(); owner = _require_owner(owner_id); get_parcel(parcel_id, owner)
    action_id = new_id(); created = now_iso()
    with connect() as connection:
        connection.execute(
            "INSERT INTO restoration_actions (id, owner_id, parcel_id, title, action_type, start_date, target, notes, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)",
            (action_id, owner, parcel_id, title, action_type, start_date, target, notes, created),
        )
    return get_restoration_action(action_id, owner)


def get_restoration_action(action_id: str, owner_id: str) -> dict:
    init_db(); owner = _require_owner(owner_id)
    with connect() as connection:
        row = connection.execute("SELECT * FROM restoration_actions WHERE id = ? AND owner_id = ?", (action_id, owner)).fetchone()
        if not row:
            raise NotFoundError(f"Restoration action {action_id!r} was not found.")
        entries = connection.execute("SELECT * FROM restoration_entries WHERE action_id = ? AND owner_id = ? ORDER BY entry_date DESC, created_at DESC", (action_id, owner)).fetchall()
    result = {k: row[k] for k in row.keys()} if not isinstance(row, dict) else dict(row)
    result.pop("owner_id", None)
    result["entries"] = [{k:v for k,v in _restoration_entry_row(e).items() if k!="owner_id"} for e in entries]
    return result


def list_restoration(parcel_id: str, owner_id: str) -> list[dict]:
    init_db(); owner = _require_owner(owner_id); get_parcel(parcel_id, owner)
    with connect() as connection:
        rows = connection.execute("SELECT * FROM restoration_actions WHERE parcel_id = ? AND owner_id = ? ORDER BY start_date DESC, created_at DESC", (parcel_id, owner)).fetchall()
        actions = []
        for row in rows:
            action = {k: row[k] for k in row.keys()} if not isinstance(row, dict) else dict(row)
            action_id = action["id"]
            entries = connection.execute("SELECT * FROM restoration_entries WHERE action_id = ? AND owner_id = ? ORDER BY entry_date DESC, created_at DESC", (action_id, owner)).fetchall()
            action.pop("owner_id", None)
            action["entries"] = [{k:v for k,v in _restoration_entry_row(e).items() if k!="owner_id"} for e in entries]
            actions.append(action)
    return actions


def add_restoration_entry(owner_id: str, action_id: str, entry_date: str, note: str, photo_id: str | None = None) -> dict:
    init_db(); owner = _require_owner(owner_id)
    # ownership check via action
    get_restoration_action(action_id, owner)
    entry_id = new_id(); created = now_iso()
    with connect() as connection:
        connection.execute(
            "INSERT INTO restoration_entries (id, owner_id, action_id, entry_date, note, photo_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (entry_id, owner, action_id, entry_date, note, photo_id, created),
        )
    return {"id": entry_id, "action_id": action_id, "entry_date": entry_date, "note": note, "photo_id": photo_id, "created_at": created}


def delete_restoration_action(action_id: str, owner_id: str) -> None:
    init_db(); owner = _require_owner(owner_id)
    get_restoration_action(action_id, owner)
    with connect() as connection:
        connection.execute("DELETE FROM restoration_actions WHERE id = ? AND owner_id = ?", (action_id, owner))
