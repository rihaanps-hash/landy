"""FastAPI entry point for the local LANDY backend."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .analysis import run_analysis
from .boundaries import load_boundaries
from .config import settings
from .ee_client import initialize, status
from .errors import LandyError
from .models import AnalyzeRequest

app = FastAPI(
    title="LANDY local data service",
    description="Local bridge to live Google Earth Engine data. No credentials are exposed to the browser.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

_boundary_cache: dict | None = None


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


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "service": "landy-local"}


@app.get("/api/status")
def get_status() -> dict:
    return status()


@app.get("/api/boundaries")
def get_boundaries() -> dict:
    global _boundary_cache
    if _boundary_cache is None:
        _boundary_cache = load_boundaries(initialize())
    return _boundary_cache


@app.post("/api/analyze")
def analyze(request: AnalyzeRequest) -> dict:
    result = run_analysis(
        geometry=request.geometry,
        start_value=request.startDate,
        end_value=request.endDate,
        area_name=request.areaName,
    )
    result["generated_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    return result
