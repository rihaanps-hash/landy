"""FastAPI entry point for the local LANDY backend."""

from __future__ import annotations

import os
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from . import admin, reports, service, store
from .auth import AuthError, get_bearer_token, verify_bearer_token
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

PUBLIC_PATHS = {"/api/health", "/api/status", "/api/boundaries", "/api/admin/check", "/api/sample-parcels"}


def _is_public(request: Request) -> bool:
    path = request.scope["path"]
    if path in PUBLIC_PATHS:
        return True
    # Shared report links are readable by anyone holding the token.
    if path.startswith("/api/reports/") and request.method in {"GET", "POST"}:
        return True
    # Photos embedded in a shared report must load without a Bearer header;
    # the upload route itself still checks ownership or shared-report inclusion.
    if path.startswith("/api/uploads/") and request.method == "GET":
        return True
    return False


def _optional_auth(request: Request) -> bool:
    return request.scope["path"].startswith("/api/uploads/") and request.method == "GET"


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
    # Resolve user identity (Supabase token or local dev fallback).
    token = get_bearer_token(request.headers.get("authorization"))
    public = _is_public(request)
    try:
        request.state.user = verify_bearer_token(token)
    except AuthError as exc:
        # Public routes (shared reports, health/status) work without auth.
        # Uploads allow unauthenticated shared-report images while checking
        # ownership or link inclusion inside the route.
        if public or _optional_auth(request):
            request.state.user = None
        else:
            return JSONResponse(status_code=exc.status_code, content={"error": exc.code, "detail": exc.message})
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
    for sample_parcel in sample_data.SAMPLE_PARCELS:
        geometry = sample_data.sample_parcel_geometry(sample_parcel)
        lon, lat = centroid_latlon(geometry)
        store.seed_parcel_once(
            sample_parcel["id"],
            sample_parcel["name"],
            geometry,
            approximate_area_ha(geometry),
            (lat, lon),
            sample_parcel["notes"],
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
    if settings.postgres_configured:
        result["storage"] = "Supabase Postgres (per-user) + local uploads"
    else:
        result["storage"] = (
            "temporary serverless disk (not durable)"
            if os.environ.get("VERCEL")
            else "local SQLite + local uploads"
        )
    result["auth"] = "supabase" if settings.auth_configured else "local"
    result["supabase_url"] = settings.supabase_url
    result["supabase_anon_key"] = settings.supabase_anon_key
    result["auth_required"] = bool(settings.auth_configured)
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
def analyze(request: AnalyzeRequest, http: Request) -> dict:
    owner_id = _user_id(http)
    parcel = None
    if request.parcelId:
        # Allow analyzing own parcels; sample parcels are read-only examples.
        try:
            parcel = store.get_parcel(request.parcelId, owner_id)
        except NotFoundError:
            parcel = store.get_sample_parcel(request.parcelId)
    if parcel is not None:
        return service.monitor_parcel(parcel["id"], request.startDate, request.endDate, owner_id=owner_id, sample=(parcel.get("source") == "sample"))
    return service.analyze_area(
        geometry=request.geometry,
        start_value=request.startDate,
        end_value=request.endDate,
        area_name=request.areaName,
    )


# --------------------------------------------------------------------------- #
# parcels
# --------------------------------------------------------------------------- #
def _user_id(request: Request) -> str:
    user = getattr(request.state, "user", None)
    if user is None or not getattr(user, "id", None):
        raise AuthError("Please sign in to use your saved fields.")
    return user.id


def _parcel_fields(geometry: dict) -> dict:
    geometry = validate_geometry(geometry)
    lon, lat = centroid_latlon(geometry)
    return {
        "geometry": geometry,
        "area_ha": approximate_area_ha(geometry),
        "centroid": (lat, lon),
    }


@app.get("/api/parcels")
def list_parcels(request: Request) -> dict:
    return {"parcels": store.list_parcels(_user_id(request))}


@app.get("/api/sample-parcels")
def list_sample_parcels() -> dict:
    return {"parcels": store.list_sample_parcels()}


@app.post("/api/parcels")
def create_parcel(request: ParcelCreate, http: Request) -> dict:
    owner_id = _user_id(http)
    fields = _parcel_fields(request.geometry)
    return store.create_parcel(
        owner_id,
        request.name.strip(),
        fields["geometry"],
        fields["area_ha"],
        fields["centroid"],
        notes=request.notes,
        source=request.source,
    )


@app.post("/api/parcels/import")
def import_parcel(request: ImportRequest, http: Request) -> dict:
    owner_id = _user_id(http)
    geometry = parse_geometry(request.content, request.format)
    fields = _parcel_fields(geometry)
    return store.create_parcel(
        owner_id,
        request.name.strip() or "Imported parcel",
        fields["geometry"],
        fields["area_ha"],
        fields["centroid"],
        notes=request.notes,
        source="imported",
    )


@app.get("/api/parcels/{parcel_id}")
def get_parcel(parcel_id: str, request: Request) -> dict:
    owner_id = _user_id(request)
    try:
        return store.get_parcel(parcel_id, owner_id)
    except NotFoundError:
        # Read-only example parcel.
        return store.get_sample_parcel(parcel_id)


@app.patch("/api/parcels/{parcel_id}")
def update_parcel(parcel_id: str, request: ParcelUpdate, http: Request) -> dict:
    owner_id = _user_id(http)
    fields: dict = {}
    if request.name is not None:
        fields["name"] = request.name.strip()
    if request.notes is not None:
        fields["notes"] = request.notes
    if request.geometry is not None:
        geometry_fields = _parcel_fields(request.geometry)
        fields.update(geometry_fields)
    return store.update_parcel(parcel_id, owner_id, fields)


@app.delete("/api/parcels/{parcel_id}")
def delete_parcel(parcel_id: str, request: Request) -> dict:
    store.delete_parcel(parcel_id, _user_id(request))
    return {"deleted": True}


@app.get("/api/parcels/{parcel_id}/monitor")
def monitor_parcel(
    parcel_id: str,
    request: Request,
    start: str | None = None,
    end: str | None = None,
) -> dict:
    default_start, default_end = service.default_range()
    owner_id = _user_id(request)
    sample = False
    try:
        store.get_parcel(parcel_id, owner_id)
    except NotFoundError:
        store.get_sample_parcel(parcel_id)
        sample = True
    return service.monitor_parcel(parcel_id, start or default_start, end or default_end, owner_id=owner_id, sample=sample)


# --------------------------------------------------------------------------- #
# field notebook and photos
# --------------------------------------------------------------------------- #
@app.get("/api/parcels/{parcel_id}/notebook")
def list_notebook(parcel_id: str, request: Request) -> dict:
    return {"entries": store.list_notebook(parcel_id, _user_id(request))}


@app.post("/api/parcels/{parcel_id}/notebook")
def add_notebook(parcel_id: str, request: NotebookCreate, http: Request) -> dict:
    return store.add_notebook_entry(
        _user_id(http), parcel_id, request.entryDate, request.note, request.kind, request.alertRef
    )


@app.delete("/api/notebook/{entry_id}")
def delete_notebook(entry_id: str, request: Request) -> dict:
    store.delete_notebook_entry(entry_id, _user_id(request))
    return {"deleted": True}


@app.get("/api/parcels/{parcel_id}/photos")
def list_photos(parcel_id: str, request: Request) -> dict:
    return {"photos": store.list_photos(parcel_id, _user_id(request))}


@app.post("/api/parcels/{parcel_id}/photos")
async def upload_photo(
    parcel_id: str,
    request: Request,
    file: UploadFile = File(...),
    caption: str = Form(""),
    takenDate: str | None = Form(None),
    entryId: str | None = Form(None),
    kind: str = Form("field_check"),
) -> dict:
    content = await file.read()
    mime = file.content_type or "application/octet-stream"
    return store.add_photo(
        _user_id(request),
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
def delete_photo(photo_id: str, request: Request) -> dict:
    store.delete_photo(photo_id, _user_id(request))
    return {"deleted": True}


@app.get("/api/uploads/{filename}")
def get_upload(filename: str, request: Request) -> FileResponse:
    if Path(filename).name != filename:
        raise UploadError("Invalid upload path.")
    # Photos are readable by their owner, or by anyone holding a shared report
    # link that includes that photo. Nothing else is publicly readable.
    user = getattr(request.state, "user", None)
    if not (user and store.photo_owned_by(filename, user.id)) and not store.photo_in_shared_report(filename):
        raise NotFoundError("That photo is not stored on this instance.")
    path = Path(settings.upload_dir) / filename
    if not path.exists():
        raise NotFoundError("That photo is not stored on this instance.")
    return FileResponse(path)


# --------------------------------------------------------------------------- #
# soil records
# --------------------------------------------------------------------------- #
@app.get("/api/parcels/{parcel_id}/soil")
def list_soil(parcel_id: str, request: Request) -> dict:
    return {"entries": store.list_soil(parcel_id, _user_id(request))}


@app.post("/api/parcels/{parcel_id}/soil")
def add_soil(parcel_id: str, request: SoilCreate, http: Request) -> dict:
    return store.add_soil_entry(
        _user_id(http), parcel_id, request.source, request.values, request.entryDate, request.notes
    )


@app.delete("/api/soil/{entry_id}")
def delete_soil(entry_id: str, request: Request) -> dict:
    store.delete_soil_entry(entry_id, _user_id(request))
    return {"deleted": True}


# --------------------------------------------------------------------------- #
# reports
# --------------------------------------------------------------------------- #
@app.get("/api/parcels/{parcel_id}/reports")
def list_reports(parcel_id: str, request: Request) -> dict:
    return {"reports": store.list_reports(parcel_id, _user_id(request))}


@app.post("/api/parcels/{parcel_id}/reports")
def create_report(parcel_id: str, request: ReportCreate, http: Request) -> dict:
    owner_id = _user_id(http)
    parcel = store.get_parcel(parcel_id, owner_id)
    if request.startDate and request.endDate:
        start_value, end_value = request.startDate, request.endDate
    else:
        start_value, end_value = service.default_range()
    analysis = service.monitor_parcel(
        parcel_id, start_value, end_value, owner_id=owner_id, persist_new_image=False
    )
    title = request.title.strip() or f"{parcel['name']} - land-monitoring report"
    return reports.create_share(parcel_id, title, analysis, owner_id=owner_id)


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
def delete_report(report_id: str, request: Request) -> dict:
    store.delete_report(report_id, _user_id(request))
    return {"deleted": True}


# --------------------------------------------------------------------------- #
# restoration
# --------------------------------------------------------------------------- #
@app.get("/api/parcels/{parcel_id}/restoration")
def list_restoration(parcel_id: str, request: Request) -> dict:
    return {"actions": store.list_restoration(parcel_id, _user_id(request))}


@app.post("/api/parcels/{parcel_id}/restoration")
def create_restoration(parcel_id: str, request: RestorationCreate, http: Request) -> dict:
    return store.create_restoration_action(
        _user_id(http),
        parcel_id,
        request.title,
        request.actionType,
        request.startDate,
        request.target,
        request.notes,
    )


@app.post("/api/restoration/{action_id}/entries")
def add_restoration_entry(action_id: str, request: RestorationEntryCreate, http: Request) -> dict:
    return store.add_restoration_entry(
        _user_id(http), action_id, request.entryDate, request.note, request.photoId
    )


@app.delete("/api/restoration/{action_id}")
def delete_restoration(action_id: str, request: Request) -> dict:
    store.delete_restoration_action(action_id, _user_id(request))
    return {"deleted": True}
