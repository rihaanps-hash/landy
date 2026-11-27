"""Request bodies for the local API."""

from pydantic import BaseModel, Field


class AnalyzeRequest(BaseModel):
    geometry: dict = Field(description="GeoJSON Polygon or MultiPolygon for the area of interest")
    startDate: str = Field(description="YYYY-MM-DD")
    endDate: str = Field(description="YYYY-MM-DD")
    areaName: str = Field(default="", description="District name or user label for the report")
