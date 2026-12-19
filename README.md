# LANDY — parcel land monitoring prototype

LANDY is a land-monitoring workspace for farmers and landowners. It keeps multiple saved
parcels, retrieves satellite and climate evidence for each one, and combines that evidence with
a dated field notebook, photos, shareable incident reports and restoration tracking.

> **This prototype cannot confirm illegal activity or land degradation.** Satellite results are
> signals for investigation, not proof. A field check and local knowledge are required before any
> decision.

## What is implemented

- **Saved parcels** — draw a polygon, search by coordinates, or import GeoJSON/KML. Every parcel
  keeps its own area, notes, monitoring history, notebook, photos, soil records and reports.
- **Per-parcel monitoring** — Sentinel-2 true colour, NDVI and EVI; Dynamic World land-cover
  composition and change; CHIRPS rainfall; ERA5-Land temperature and soil moisture; Hansen forest
  change; NASA FIRMS fire detections; SRTM elevation/slope; modelled SoilGrids properties; and an
  optional Open-Meteo forecast.
- **New-imagery check** — compares the latest clear observation with the last date recorded for the
  parcel. It reports image dates, observation counts, data gaps and a transparent confidence label.
  It never promises daily captures.
- **Field notebook** — dated notes, alert references and photo uploads for on-the-ground checks.
- **Shareable reports** — a report page with the parcel boundary, before/after image dates, source
  list, estimated affected area, confidence and field notes. Each report has a self-contained
  snapshot link that works across backend instances, and is labelled as a signal for investigation.
- **Restoration tracking** — dated actions, targets, notes and photos for tree planting or other
  restoration work, with change over time.
- **Sample mode** — when Earth Engine credentials are absent, the app stays usable with a clearly
  labelled sample parcel and sample monitoring payload. Sample values are marked everywhere and no
  satellite tiles are fabricated.
- **Personal profile and appearance** — a profile panel stores a display name, role, organisation,
  location, contact details, bio, units and avatar colour in the browser. The same panel switches
  between light and dark themes and four UI fonts. The dashboard greets the saved name.
- **Weather panel** — shows the Open-Meteo current conditions and 5-day forecast attached to an
  analysis, and an empty state until one is available. Sample values appear only in sample mode.
  Forecast values are not presented as field measurements.
- **Resilient startup** — the HTML contains a visible LANDY loading panel before JavaScript runs, and
  a crash guard shows a readable error screen with reload and reset-preferences actions if rendering
  fails. Profile and appearance choices are stored only in the browser (`localStorage`).

The interface keeps the existing LANDY glass-panel design. New capabilities appear through the
existing sidebar and overlay patterns rather than a redesign.

## Project structure

```text
landy/
  main.py                 # Vercel FastAPI entrypoint; serves the built frontend
  backend/
    app/
      main.py             # FastAPI routes: parcels, monitor, notebook, photos, soil,
                          # reports, restoration, status and analysis
      config.py           # environment configuration and prototype thresholds
      ee_client.py        # lazy Earth Engine init (ADC or service account)
      service.py          # live monitoring with labelled sample fallback
      monitoring.py       # orchestrates each dataset section
      store.py            # SQLite records and local photo files
      reports.py          # shareable report builder
      sample.py           # labelled sample monitoring payload
      sources.py          # dataset catalogue shown in the interface
      sentinel.py         # Sentinel-2 queries, cloud filtering, composites
      imagery.py          # available observations, map tiles, image dates
      landcover.py        # Dynamic World composition and change
      climate.py          # ERA5-Land temperature and soil moisture
      forest.py           # Hansen tree cover and loss
      fire.py             # NASA FIRMS detections
      soil.py             # SoilGrids REST properties
      terrain.py          # SRTM elevation and slope
      forecast.py         # Open-Meteo forecast
      alerts.py           # optional Global Nature Watch comparison layer
      kml.py              # GeoJSON/KML import validation
      dates.py, geo.py, indices.py, cloud_mask.py, confidence.py, anomaly.py
    requirements.txt
  src/
    App.tsx               # workspace state and views
    api/client.ts         # API calls
    components/           # map, panels, parcel/notebook/report/restoration views
    lib/                  # geometry, dates/formatting, exports
    styles.css            # existing design tokens plus new feature styles
  .env.example
  vercel.json
  requirements.txt        # Vercel installs these Python dependencies
```

## Requirements

- Node.js 18+ and npm
- Python 3.10+
- Optional for live data: a Google Cloud project with the Earth Engine API enabled and Earth Engine
  registered for noncommercial use

## Run locally

```powershell
npm install
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
Copy-Item .env.example .env
```

Terminal 1 — backend:

```powershell
.\.venv\Scripts\Activate.ps1
uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

Terminal 2 — frontend:

```powershell
npm run dev
```

Open <http://127.0.0.1:5173/>. The frontend calls `VITE_API_URL` (default
`http://localhost:8000`). Without Earth Engine credentials, `/api/status` reports sample mode and the
dashboard loads the Warangal sample parcel automatically. Sample parcels for Ludhiana (Punjab),
Nashik (Maharashtra) and Mandya (Karnataka) are in **My parcels**.

Useful checks:

```powershell
npm run typecheck
npm run build
$env:PYTHONPATH='backend'; python -m unittest discover -s backend/tests -v
```

## Live Earth Engine setup

1. In the [Google Cloud Console](https://console.cloud.google.com/), create or select a project.
2. Enable the **Earth Engine API** for that project.
3. Register the project for Earth Engine noncommercial use and make sure it is approved.
4. Set `EE_PROJECT_ID` in `.env`:

   ```ini
   EE_PROJECT_ID=your-cloud-project-id
   ```

5. Authenticate the backend. For local development, Application Default Credentials work:

   ```powershell
   earthengine authenticate
   ```

   For a headless/serverless deployment, create a service account with Earth Engine access and
   provide its key through an environment variable. Keep the key outside git:

   ```ini
   EE_SERVICE_ACCOUNT=landy-service@your-project.iam.gserviceaccount.com
   EE_CREDENTIALS_JSON={"type":"service_account",...}
   ```

   `EE_CREDENTIALS_FILE` is also supported for a mounted key file. The browser never receives a
   credential; only this backend talks to Earth Engine.

6. Restart the backend and check <http://localhost:8000/api/status>. It should report
   `configured: true` and `mode: "live"`.

Live datasets depend on cloud cover and satellite revisit timing. "Latest image" always means the
latest available clear observation, not a real-time or daily capture.

If `/api/status` reports live mode and analysis data loads, but the map layer list stays disabled with
an `earthengine.maps.create` permission error, grant the service account the **Earth Engine Resource
Writer** role (`roles/earthengine.writer`) on the Google Cloud project. Computations work with the
Resource Viewer role, but interactive map tiles additionally require `maps.create`. The current
deployment has this role and returns live true-colour, NDVI, EVI and anomaly tiles.

## Deploy to Vercel

The repository is configured for Vercel's FastAPI preset. `main.py` exposes the FastAPI app and
calls `app.frontend("/", directory="dist")`, so Vercel builds the Vite frontend into `dist`, promotes
those files to the CDN, and routes API traffic to the Python function.

```powershell
npx vercel --prod
```

Set these environment variables in the Vercel project (Settings → Environment Variables):

| Variable | Purpose |
| --- | --- |
| `EE_PROJECT_ID` | Google Cloud project with the Earth Engine API enabled |
| `EE_SERVICE_ACCOUNT` | Service-account email used by Earth Engine |
| `EE_CREDENTIALS_JSON` | Full service-account JSON, stored as a Vercel secret |
| `ALLOWED_ORIGINS` | Optional comma-separated origins if you use a separate frontend |
| `LANDY_ADMIN_KEY` | Recommended for a public site. When set, creating, editing and deleting records needs this key (entered under Settings → Editing). Viewing and running analyses stay open |

`VITE_API_URL` can be left unset on Vercel: the built frontend calls `/api` on the same origin.

### Current deployment

The prototype is deployed at <https://landy-sigma.vercel.app>. Earth Engine credentials are supplied
only through the Vercel project's environment variables, never through git, so `/api/status` reports
`mode: "live"` and `sample_data: false` for that deployment. True-colour, NDVI, EVI and anomaly map
layers are generated by Earth Engine on the backend and served as tiles; no credentials reach the
browser. Sample mode remains the automatic fallback when a backend has no Earth Engine configuration.
The frontend is served with `Cache-Control: public, max-age=0, must-revalidate`; if a browser still
shows an older build, hard-refresh once (`Ctrl + Shift + R` or `Cmd + Shift + R`).

### Serverless persistence caveat

Vercel functions have an ephemeral filesystem. On Vercel, LANDY stores SQLite and uploaded photos
under `/tmp/landy`, so saved parcels, notebook entries and photos can disappear after a cold start or
be split between instances. Shared report links are different: the report snapshot is compressed into
the link itself, so a link created on one instance can be opened on another. Photos referenced by
that report can still disappear with their instance. The app remains fully functional for demos and
single-session use, but production use needs durable external storage (for example a hosted Postgres
database and object storage) and a small storage adapter in `backend/app/store.py`. Set
`LANDY_DATA_DIR` to a writable mounted path if you deploy on a host with persistent disk.

## Data and methods

| Dataset | Source | Use |
| --- | --- | --- |
| Sentinel-2 L2A surface reflectance | `COPERNICUS/S2_SR_HARMONIZED` | True colour, NDVI, EVI, observation dates |
| Dynamic World | `GOOGLE/DYNAMICWORLD/V1` | Land-cover fractions, probabilities and change |
| CHIRPS v3 daily rainfall | `UCSB-CHC/CHIRPS/V3/DAILY_SAT` | Monthly regional rainfall context (~5.6 km) |
| ERA5-Land | `ECMWF/ERA5_LAND/DAILY_AGGR` | Regional temperature and modelled soil moisture |
| Hansen Global Forest Change | `UMD/hansen/global_forest_change_2023_v1_11` | Historical tree cover and annual loss |
| NASA FIRMS VIIRS | `FIRMS` | Active-fire detections near the parcel |
| SoilGrids | ISRIC REST API | Modelled pH, organic carbon, sand and clay (250 m) |
| SRTM | `USGS/SRTMGL1_003` | Elevation and derived slope |
| Open-Meteo | Open-Meteo API | Optional short-term forecast; noncommercial terms apply |
| Global Nature Watch | Optional EE asset (`GNW_ALERTS_ASSET`) | Optional alert comparison, not enabled by default |
| FAO GAUL 2025 | `FAO/GAUL_SIMPLIFIED_500m/2025/level1` and `level2` | Navigation boundaries only |

- **Boundaries and ownership.** FAO GAUL is a simplified 500 m boundary layer for navigation. It is
  never proof of ownership. A drawn polygon is an area of interest, not an official survey.
- **Cloud mask.** Sentinel-2 scene-classification classes 4, 5, 6 and 7 are kept; cloud shadows,
  clouds, cirrus, snow and defective pixels are discarded. Images must have at least
  `MIN_VALID_FRACTION` (default 0.20) usable pixels inside the parcel.
- **Indices.** NDVI = `(B8 − B4) / (B8 + B4)`. EVI =
  `2.5 × (B8 − B4) / (B8 + 6×B4 − 7.5×B2 + 1)`, with bands divided by 10,000 first.
- **Composites.** Monthly or season medians of clear observations. Each record keeps the
  contributing image count, mean NDVI/EVI, usable-pixel fraction and scene cloud percentage.
  Current months are compared with the same calendar months in earlier years.
- **Large areas.** Districts run as a coarse scan: 1000 m sampling, the current period plus one
  earlier year, no anomaly layer, and no per-image observation list or before/after
  comparison. The whole-state outline is coarser still: 2000 m sampling, current period only,
  scene-cloud-filtered medians, 5 km Dynamic World land-cover without the one-year comparison, and
  no active-fire query. These limits keep one serverless request inside Vercel's 60-second limit. Parcels keep
  full-resolution history, the anomaly layer and comparison imagery. The response records the
  reduced settings in `range.notes`.
- **Rainfall and climate.** CHIRPS and ERA5-Land are regional context at kilometres, not parcel
  measurements. Incomplete months are flagged.
- **Land cover.** Dynamic World class fractions are compared between two periods. Class
  probabilities are shown as data-quality context, not as a legal determination.
- **Soil.** SoilGrids values are modelled at 250 m and are not laboratory measurements. Uploaded
  Soil Health Card or lab results are stored separately and should take precedence.
- **Experimental signal.** The optional Isolation Forest signal uses real NDVI, EVI, rainfall and
  quality features from earlier same-season months. It has no training labels, accuracy score or
  validation for Telangana. It is displayed separately from measured values.
- **Confidence.** The confidence label is a transparent data-quality indicator based on observation
  count, valid-pixel fraction and coverage. It is not a model accuracy score.

If Earth Engine is unavailable, the app labels the fallback as sample data. It does not substitute
fabricated imagery, fake live dates or risk classes.

## Out of scope

- Confirmed illegal-activity, degradation or crop-diagnosis claims.
- Daily or real-time satellite guarantees.
- Property ownership or cadastral determinations.
- Agronomy advice or planting-date recommendations.
- A real 3D terrain view (the 2D/3D control explains this).
- Durable multi-user storage on serverless hosting without an external database and object store.

## Data source links

- [Sentinel-2 SR Harmonized](https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_S2_SR_HARMONIZED)
- [Dynamic World](https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_DYNAMICWORLD_V1)
- [CHIRPS v3 daily](https://developers.google.com/earth-engine/datasets/catalog/UCSB-CHC_CHIRPS_V3_DAILY_SAT)
- [ERA5-Land daily](https://developers.google.com/earth-engine/datasets/catalog/ECMWF_ERA5_LAND_DAILY_AGGR)
- [Hansen Global Forest Change](https://developers.google.com/earth-engine/datasets/catalog/UMD_hansen_global_forest_change_2023_v1_11)
- [NASA FIRMS](https://developers.google.com/earth-engine/datasets/catalog/FIRMS)
- [SoilGrids](https://soilgrids.org/)
- [SRTM](https://developers.google.com/earth-engine/datasets/catalog/USGS_SRTMGL1_003)
- [Open-Meteo](https://open-meteo.com/)
- [Global Nature Watch](https://www.globalnaturewatch.org/)
- [FAO GAUL 2025 level 1](https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_SIMPLIFIED_500m_2025_level1)
- [FAO GAUL 2025 level 2](https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_SIMPLIFIED_500m_2025_level2)
- [UNCCD SDG 15.3.1 guidance](https://www.unccd.int/resources/unccd-library/good-practice-guidance-sustainable-development-goal-sdg-indicator-1531)
