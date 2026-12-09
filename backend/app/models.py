"""Request bodies for the local API."""

from typing import Any

from pydantic import BaseModel, Field


class AnalyzeRequest(BaseModel):
    geometry: dict = Field(description="GeoJSON Polygon or MultiPolygon for the area of interest")
    startDate: str = Field(description="YYYY-MM-DD")
    endDate: str = Field(description="YYYY-MM-DD")
    areaName: str = Field(default="", description="District name or user label for the report")
    parcelId: str | None = Field(default=None, description="Optionally save the result to a parcel")


class ParcelCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    geometry: dict
    notes: str = ""
    source: str = "drawn"


class ParcelUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    geometry: dict | None = None
    notes: str | None = None


class ImportRequest(BaseModel):
    name: str = Field(default="Imported parcel", max_length=120)
    format: str = Field(default="geojson", description="geojson or kml")
    content: str = Field(description="Raw GeoJSON or KML text")
    notes: str = ""


class NotebookCreate(BaseModel):
    entryDate: str
    note: str = Field(min_length=1)
    kind: str = "field_check"
    alertRef: str | None = None


class SoilCreate(BaseModel):
    source: str = Field(default="Soil Health Card")
    entryDate: str | None = None
    values: dict[str, Any] = Field(default_factory=dict)
    notes: str = ""


class ReportCreate(BaseModel):
    title: str = ""
    startDate: str | None = None
    endDate: str | None = None


class ReportResolve(BaseModel):
    token: str = Field(min_length=1, max_length=20_000)


class RestorationCreate(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    actionType: str = "tree_planting"
    startDate: str
    target: str = ""
    notes: str = ""


class RestorationEntryCreate(BaseModel):
    entryDate: str
    note: str = Field(min_length=1)
    photoId: str | None = None
