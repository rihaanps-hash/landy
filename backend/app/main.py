"""FastAPI entry point for the local LANDY backend."""

from __future__ import annotations

import os
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from . import admin, reports, service, store
from . import sample as sample_data
from .boundaries import load_boundaries
from .config import settings
from .ee_client import initialize, status
from .errors import LandyError, NotFoundError, UploadError
from .geo import approximate_area_ha, centroid_latlon, validate_geometry
from .kml import parse_geometry
from .models import (
    AnalyzeRequest,
    ImportRequest,
    NotebookCreate,
    ParcelCreate,
    ParcelUpdate,
    ReportCreate,
    ReportResolve,
    RestorationCreate,
    RestorationEntryCreate,
    SoilCreate,
)

app = FastAPI(
    title="LANDY local data service",
    description=(
        "Local bridge to Google Earth Engine plus private, on-device parcel records. "
        "No credentials are exposed to the browser."
    ),
    version="0.2.0",
)

@app.middleware("http")
async def require_admin_key(request: Request, call_next):
    supplied = request.headers.get(admin.HEADER, "")
    if not admin.is_allowed(request.method, request.scope["path"], supplied, settings.admin_key):
        return JSONResponse(
            status_code=401,
            content={
                "error": "admin_key_required",
                "detail": "This site is view-only for visitors. If it is yours, unlock editing in Settings.",
            },
        )
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

_boundary_cache: dict | None = None


@app.on_event("startup")
def startup() -> None:
    store.init_db()
    if not store.list_parcels():
        geometry = sample_data.sample_parcel_geometry()
        lon, lat = centroid_latlon(geometry)
        store.create_parcel(
            "Sample parcel (Warangal)",
            geometry,
            approximate_area_ha(geometry),
            (lat, lon),
            notes=(
                "Clearly labelled sample parcel created so the app is usable before Earth "
                "Engine setup. Edit or delete it at any time."
            ),
            source="sample",
            parcel_id=sample_data.SAMPLE_PARCEL_ID,
        )


@app.exception_handler(LandyError)
async def landy_error_handler(_: Request, exc: LandyError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.code, "detail": exc.message},
    )


@app.exception_handler(Exception)
async def unexpected_error_handler(_: Request, exc: Exception) -> JSONResponse:
    # Do not return stack traces or credential-adjacent details to the browser.
    return JSONResponse(
        status_code=500,
        content={
            "error": "unexpected_error",
            "detail": f"The local data service failed: {type(exc).__name__}: {exc}",
        },
    )


# --------------------------------------------------------------------------- #
# status and legacy endpoints
# --------------------------------------------------------------------------- #
@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "service": "landy-local", "version": "0.2.0"}


@app.get("/api/status")
def get_status() -> dict:
    result = status()
    result["mode"] = "live" if result.get("configured") else "sample"
    result["sample_data"] = not result.get("configured")
    result["storage"] = (
        "temporary serverless disk (not durable)"
        if os.environ.get("VERCEL")
        else "local SQLite + local uploads"
    )
    return result


@app.get("/api/admin/check")
def check_admin(request: Request) -> dict:
    supplied = request.headers.get(admin.HEADER, "")
    return {
        "required": bool(settings.admin_key),
        "ok": admin.key_matches(supplied, settings.admin_key),
    }


@app.get("/api/boundaries")
def get_boundaries() -> dict:
    global _boundary_cache
    if _boundary_cache is None:
        _boundary_cache = load_boundaries(initialize())
    return _boundary_cache


@app.post("/api/analyze")
def analyze(request: AnalyzeRequest) -> dict:
    parcel = store.get_parcel(request.parcelId) if request.parcelId else None
    if parcel is not None:
        return service.monitor_parcel(parcel["id"], request.startDate, request.endDate)
    return service.analyze_area(
        geometry=request.geometry,
        start_value=request.startDate,
        end_value=request.endDate,
        area_name=request.areaName,
    )


# --------------------------------------------------------------------------- #
# parcels
# --------------------------------------------------------------------------- #
def _parcel_fields(geometry: dict) -> dict:
    geometry = validate_geometry(geometry)
    lon, lat = centroid_latlon(geometry)
    return {
        "geometry": geometry,
        "area_ha": approximate_area_ha(geometry),
        "centroid": (lat, lon),
    }


@app.get("/api/parcels")
def list_parcels() -> dict:
    return {"parcels": store.list_parcels()}


@app.post("/api/parcels")
def create_parcel(request: ParcelCreate) -> dict:
    fields = _parcel_fields(request.geometry)
    return store.create_parcel(
        request.name.strip(),
        fields["geometry"],
        fields["area_ha"],
        fields["centroid"],
        notes=request.notes,
        source=request.source,
    )


@app.post("/api/parcels/import")
def import_parcel(request: ImportRequest) -> dict:
    geometry = parse_geometry(request.content, request.format)
    fields = _parcel_fields(geometry)
    return store.create_parcel(
        request.name.strip() or "Imported parcel",
        fields["geometry"],
        fields["area_ha"],
        fields["centroid"],
        notes=request.notes,
        source="imported",
    )


@app.get("/api/parcels/{parcel_id}")
def get_parcel(parcel_id: str) -> dict:
    return store.get_parcel(parcel_id)


@app.patch("/api/parcels/{parcel_id}")
def update_parcel(parcel_id: str, request: ParcelUpdate) -> dict:
    fields: dict = {}
    if request.name is not None:
        fields["name"] = request.name.strip()
    if request.notes is not None:
        fields["notes"] = request.notes
    if request.geometry is not None:
        geometry_fields = _parcel_fields(request.geometry)
        fields.update(geometry_fields)
    return store.update_parcel(parcel_id, fields)


@app.delete("/api/parcels/{parcel_id}")
def delete_parcel(parcel_id: str) -> dict:
    store.delete_parcel(parcel_id)
    return {"deleted": True}


@app.get("/api/parcels/{parcel_id}/monitor")
def monitor_parcel(
    parcel_id: str,
    start: str | None = None,
    end: str | None = None,
) -> dict:
    default_start, default_end = service.default_range()
    return service.monitor_parcel(parcel_id, start or default_start, end or default_end)


# --------------------------------------------------------------------------- #
# field notebook and photos
# --------------------------------------------------------------------------- #
@app.get("/api/parcels/{parcel_id}/notebook")
def list_notebook(parcel_id: str) -> dict:
    return {"entries": store.list_notebook(parcel_id)}


@app.post("/api/parcels/{parcel_id}/notebook")
def add_notebook(parcel_id: str, request: NotebookCreate) -> dict:
    return store.add_notebook_entry(
        parcel_id, request.entryDate, request.note, request.kind, request.alertRef
    )


@app.delete("/api/notebook/{entry_id}")
def delete_notebook(entry_id: str) -> dict:
    store.delete_notebook_entry(entry_id)
    return {"deleted": True}


@app.get("/api/parcels/{parcel_id}/photos")
def list_photos(parcel_id: str) -> dict:
    return {"photos": store.list_photos(parcel_id)}


@app.post("/api/parcels/{parcel_id}/photos")
async def upload_photo(
    parcel_id: str,
    file: UploadFile = File(...),
    caption: str = Form(""),
    takenDate: str | None = Form(None),
    entryId: str | None = Form(None),
    kind: str = Form("field_check"),
) -> dict:
    content = await file.read()
    mime = file.content_type or "application/octet-stream"
    return store.add_photo(
        parcel_id,
        content,
        mime,
        original_name=file.filename or "",
        caption=caption,
        taken_date=takenDate,
        entry_id=entryId,
        kind=kind,
    )


@app.delete("/api/photos/{photo_id}")
def delete_photo(photo_id: str) -> dict:
    store.delete_photo(photo_id)
    return {"deleted": True}


@app.get("/api/uploads/{filename}")
def get_upload(filename: str) -> FileResponse:
    if Path(filename).name != filename:
        raise UploadError("Invalid upload path.")
    path = Path(settings.upload_dir) / filename
    if not path.exists():
        raise NotFoundError("That photo is not stored on this local instance.")
    return FileResponse(path)


# --------------------------------------------------------------------------- #
# soil records
# --------------------------------------------------------------------------- #
@app.get("/api/parcels/{parcel_id}/soil")
def list_soil(parcel_id: str) -> dict:
    return {"entries": store.list_soil(parcel_id)}


@app.post("/api/parcels/{parcel_id}/soil")
def add_soil(parcel_id: str, request: SoilCreate) -> dict:
    return store.add_soil_entry(
        parcel_id, request.source, request.values, request.entryDate, request.notes
    )


@app.delete("/api/soil/{entry_id}")
def delete_soil(entry_id: str) -> dict:
    store.delete_soil_entry(entry_id)
    return {"deleted": True}


# --------------------------------------------------------------------------- #
# reports
# --------------------------------------------------------------------------- #
@app.get("/api/parcels/{parcel_id}/reports")
def list_reports(parcel_id: str) -> dict:
    return {"reports": store.list_reports(parcel_id)}


@app.post("/api/parcels/{parcel_id}/reports")
def create_report(parcel_id: str, request: ReportCreate) -> dict:
    parcel = store.get_parcel(parcel_id)
    if request.startDate and request.endDate:
        start_value, end_value = request.startDate, request.endDate
    else:
        start_value, end_value = service.default_range()
    analysis = service.monitor_parcel(
        parcel_id, start_value, end_value, persist_new_image=False
    )
    title = request.title.strip() or f"{parcel['name']} · land-monitoring report"
    return reports.create_share(parcel_id, title, analysis)


def _resolve_report(token: str) -> dict:
    try:
        return store.get_report_by_token(token)
    except NotFoundError:
        payload = reports.decode_share_token(token)
        if payload is None:
            raise
        # Shared snapshots are self-contained so a link keeps working on another
        # serverless instance with a different temporary database.
        return {
            "id": f"shared-{token[:12]}",
            "parcel_id": payload["parcel"].get("id", ""),
            "token": token,
            "title": payload["title"],
            "payload": payload,
            "created_at": payload["created_at"],
        }


@app.get("/api/reports/{token}")
def get_report(token: str) -> dict:
    return _resolve_report(token)


@app.post("/api/reports/resolve")
def resolve_report(request: ReportResolve) -> dict:
    # Long snapshot tokens travel in the POST body because serverless proxies
    # reject very long URL paths. The browser keeps the token in the URL fragment.
    return _resolve_report(request.token.strip())


@app.delete("/api/reports/{report_id}")
def delete_report(report_id: str) -> dict:
    store.delete_report(report_id)
    return {"deleted": True}


# --------------------------------------------------------------------------- #
# restoration
# --------------------------------------------------------------------------- #
@app.get("/api/parcels/{parcel_id}/restoration")
def list_restoration(parcel_id: str) -> dict:
    return {"actions": store.list_restoration(parcel_id)}


@app.post("/api/parcels/{parcel_id}/restoration")
def create_restoration(parcel_id: str, request: RestorationCreate) -> dict:
    return store.create_restoration_action(
        parcel_id,
        request.title,
        request.actionType,
        request.startDate,
        request.target,
        request.notes,
    )


@app.post("/api/restoration/{action_id}/entries")
def add_restoration_entry(action_id: str, request: RestorationEntryCreate) -> dict:
    return store.add_restoration_entry(
        action_id, request.entryDate, request.note, request.photoId
    )


@app.delete("/api/restoration/{action_id}")
def delete_restoration(action_id: str) -> dict:
    store.delete_restoration_action(action_id)
    return {"deleted": True}
