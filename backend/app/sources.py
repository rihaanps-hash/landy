"""Dataset catalogue shown in the interface and attached to every result."""

from __future__ import annotations

SENTINEL2 = "COPERNICUS/S2_SR_HARMONIZED"
DYNAMIC_WORLD = "GOOGLE/DYNAMICWORLD/V1"
CHIRPS = "UCSB-CHC/CHIRPS/V3/DAILY_SAT"
ERA5_LAND = "ECMWF/ERA5_LAND/DAILY_AGGR"
HANSEN = "UMD/hansen/global_forest_change_2023_v1_11"
FIRMS = "FIRMS"
SRTM = "USGS/SRTMGL1_003"
GAUL_L1 = "FAO/GAUL_SIMPLIFIED_500m/2025/level1"
GAUL_L2 = "FAO/GAUL_SIMPLIFIED_500m/2025/level2"
SOILGRIDS_REST = "SoilGrids (ISRIC REST API)"

DATA_SOURCES: list[dict] = [
    {
        "name": "Sentinel-2 level-2A surface reflectance (harmonized)",
        "collection": SENTINEL2,
        "url": "https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_S2_SR_HARMONIZED",
        "detail": "10 m imagery from 2017 onward. Cloud- and shadow-masked true colour, NDVI and EVI. Imagery is the latest available clear observation, not real-time.",
        "category": "imagery",
        "optional": False,
    },
    {
        "name": "Dynamic World near-real-time land cover",
        "collection": DYNAMIC_WORLD,
        "url": "https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_DYNAMICWORLD_V1",
        "detail": "10 m land-cover class fractions and per-class probabilities. Used for land-cover composition and change between two periods.",
        "category": "land-cover",
        "optional": False,
    },
    {
        "name": "CHIRPS v3 daily rainfall",
        "collection": CHIRPS,
        "url": "https://developers.google.com/earth-engine/datasets/catalog/UCSB-CHC_CHIRPS_V3_DAILY_SAT",
        "detail": "About 5.6 km resolution. Regional rainfall context only; it cannot measure rainfall at an individual parcel.",
        "category": "rainfall",
        "optional": False,
    },
    {
        "name": "ERA5-Land daily climate reanalysis",
        "collection": ERA5_LAND,
        "url": "https://developers.google.com/earth-engine/datasets/catalog/ECMWF_ERA5_LAND_DAILY_AGGR",
        "detail": "Regional temperature and modelled soil-moisture context at roughly 11 km. Not a parcel measurement.",
        "category": "climate",
        "optional": False,
    },
    {
        "name": "Hansen Global Forest Change",
        "collection": HANSEN,
        "url": "https://developers.google.com/earth-engine/datasets/catalog/UMD_hansen_global_forest_change_2023_v1_11",
        "detail": "30 m historical tree cover for 2000 and annual forest loss. Historical context, not a current land-cover map.",
        "category": "forest",
        "optional": False,
    },
    {
        "name": "NASA FIRMS VIIRS active-fire detections",
        "collection": FIRMS,
        "url": "https://developers.google.com/earth-engine/datasets/catalog/FIRMS",
        "detail": "Regional active-fire detections near the parcel. A detection is a thermal anomaly, not proof of an illegal burn.",
        "category": "fire",
        "optional": False,
    },
    {
        "name": "SoilGrids modelled soil properties (ISRIC)",
        "collection": None,
        "url": "https://soilgrids.org/",
        "detail": "Global 250 m modelled pH, organic carbon, sand and clay from the ISRIC REST API. Not a laboratory measurement; prefer a Soil Health Card or lab result.",
        "category": "soil",
        "optional": False,
    },
    {
        "name": "SRTM digital elevation",
        "collection": SRTM,
        "url": "https://developers.google.com/earth-engine/datasets/catalog/USGS_SRTMGL1_003",
        "detail": "30 m elevation used to derive an optional slope estimate.",
        "category": "terrain",
        "optional": True,
    },
    {
        "name": "Open-Meteo forecast",
        "collection": None,
        "url": "https://open-meteo.com/",
        "detail": "Optional short-term weather forecast. Noncommercial use only under Open-Meteo's terms; it is a forecast, not an observation.",
        "category": "forecast",
        "optional": True,
    },
    {
        "name": "Global Nature Watch disturbance alerts (optional)",
        "collection": None,
        "url": "https://www.globalnaturewatch.org/",
        "detail": "Optional comparison layer. Requires a configured Earth Engine asset id (GNW_ALERTS_ASSET); not enabled by default and not substituted with another dataset.",
        "category": "alerts",
        "optional": True,
    },
    {
        "name": "FAO GAUL 2025 level 1",
        "collection": GAUL_L1,
        "url": "https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_SIMPLIFIED_500m_2025_level1",
        "detail": "Simplified 500 m state boundaries for navigation only; never proof of ownership.",
        "category": "boundaries",
        "optional": False,
    },
    {
        "name": "FAO GAUL 2025 level 2",
        "collection": GAUL_L2,
        "url": "https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_SIMPLIFIED_500m_2025_level2",
        "detail": "Simplified 500 m district boundaries for navigation only; never property boundaries.",
        "category": "boundaries",
        "optional": False,
    },
]

SOURCE_BY_CATEGORY = {source["category"]: source for source in DATA_SOURCES}


def source_for(category: str) -> dict:
    return SOURCE_BY_CATEGORY.get(category, {})


def image_label() -> str:
    return "Latest available clear observation (not real-time imagery)"
