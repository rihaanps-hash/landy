# LANDY — Telangana land monitoring prototype

A local, experimental land-monitoring prototype for Telangana, India. It pairs a project
showcase with an interactive dashboard that retrieves **live Google Earth Engine data** for a
district or a user-drawn area of interest.

> **This prototype cannot confirm land degradation.** It shows measured satellite and rainfall
> evidence plus one clearly separated, unvalidated anomaly signal. A field check and local
> knowledge are required before any decision.

## What is implemented

- **Showcase view** — purpose, the six-step monitoring cycle, limitations and linked data sources.
- **Dashboard** — dark-glass desktop workspace with a Leaflet map, district selector, polygon
  drawing, real Earth Engine tile layers, date ranges, monthly charts, an analysis/result panel,
  session history and CSV/text export.
- **Local FastAPI backend** — the only place that talks to Earth Engine. The browser never sees
  credentials.

### Project structure

```text
landy/
  backend/
    app/
      main.py          # FastAPI endpoints: status, boundaries, analyze
      config.py        # environment configuration and prototype thresholds
      ee_client.py     # lazy Earth Engine init + status
      ee_utils.py      # map id and number helpers
      boundaries.py    # FAO GAUL 2025 field discovery (India / Telangana / districts)
      sentinel.py      # collection queries, cloud filtering, composites, map layers
      cloud_mask.py    # documented Sentinel-2 SCL mask
      indices.py       # NDVI / EVI formulas and display parameters
      rainfall.py      # CHIRPS monthly aggregation and band discovery
      dates.py         # date ranges and same-season month comparison
      geo.py           # geometry validation, approximate area, centroid
      anomaly.py       # experimental Isolation Forest signal
      analysis.py      # orchestration, evidence assembly, explanations
      models.py        # request schema
    requirements.txt
  src/
    App.tsx            # workspace state and views
    api/client.ts      # local API calls
    components/        # map, panels, showcase, sidebar, overlays
    lib/               # geometry, dates/formatting, exports
    styles.css         # design tokens + temporary visual design
  .env.example
  .gitignore
```

## Requirements

- Node.js 18+ and npm
- Python 3.10+
- A Google Cloud project with the Earth Engine API enabled and local Earth Engine credentials

## Local setup

### 1. Create / choose a Google Cloud project

1. In the [Google Cloud Console](https://console.cloud.google.com/), create or select a project.
2. Enable the **Earth Engine API** for that project
   ([direct link](https://console.cloud.google.com/apis/library/earthengine.googleapis.com)).
3. Make sure Earth Engine access is approved for the project. Billing may be required by Google,
   but this prototype does not create any cloud resources itself.

### 2. Authenticate locally with the Earth Engine CLI

In a terminal in the `landy` folder:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
earthengine-cli authenticate
```

On macOS/Linux use `python3 -m venv .venv`, `source .venv/bin/activate` and
`pip install -r backend/requirements.txt`.

For a service account (store the key **outside** the repository):

```powershell
earthengine-cli authenticate service_account --credentials C:\path\to\your\key.json
```

Never place a key, token or credential file in `src/`, in screenshots, in chat, or in git.
`.gitignore` already excludes `.env`, `credentials*.json`, `service-account*.json` and `*.pem`.

### 3. Configure the project ID

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set:

```ini
EE_PROJECT_ID=your-cloud-project-id
VITE_API_URL=http://localhost:8000
```

The backend calls `ee.Initialize(project=EE_PROJECT_ID)` lazily; the frontend only calls the
local API. `.env` files are ignored by git.

### 4. Start the app

Terminal 1 — backend:

```powershell
.\.venv\Scripts\Activate.ps1
uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

Terminal 2 — frontend:

```powershell
npm install
npm run dev
```

Open <http://localhost:5173/landy/>. Check <http://localhost:8000/api/status> — it should report
`configured: true`. If it does not, the dashboard shows setup instructions instead of fake data.

Optional checks:

```powershell
npm run build
$env:PYTHONPATH='backend'; python -m unittest discover -s backend/tests -v
```

The tests cover only pure date/geometry/anomaly logic and need no Earth Engine credentials.

## Using the dashboard

1. Select a Telangana district from the map toolbar, search by district name or coordinates, or
   use **Draw area** and click at least three corners, then **Finish area**.
2. Choose a start and end date, then **Filter & analyze**. The default range is the previous
   monsoon season (June–September).
3. Switch true colour / NDVI / EVI / vegetation anomaly layers with the **Layers** sidebar button
   or the map toolbar.
4. Open **Analysis** for measured evidence, the unvalidated signal, data-quality notes and export
   buttons. **History** lists analyses from the current session; **Settings** shows local setup.

The map pin is placed at the approximate centre of the area. The status badge reflects the local
Earth Engine connection, **not** real-time imagery. Imagery is labelled as the latest available
clear observation; clouds and revisit timing can delay a usable image.

## Data and methods

| Dataset | Earth Engine collection | Use |
| --- | --- | --- |
| Sentinel-2 L2A surface reflectance | `COPERNICUS/S2_SR_HARMONIZED` | True colour, NDVI, EVI, anomaly (2017 onward) |
| CHIRPS v3 daily rainfall | `UCSB-CHC/CHIRPS/V3/DAILY_SAT` | Monthly and same-season rainfall context (~5.6 km) |
| FAO GAUL 2025 level 1 | `FAO/GAUL_SIMPLIFIED_500m/2025/level1` | India/Telangana context |
| FAO GAUL 2025 level 2 | `FAO/GAUL_SIMPLIFIED_500m/2025/level2` | Telangana districts |

- **Boundaries:** the backend inspects actual property values in the live collections to find
  India, Telangana and the district name field; no names or codes are assumed. GAUL boundaries are
  simplified (~500 m) and are **not** property boundaries. A drawn polygon is only an area of
  interest, not an official survey.
- **Cloud mask:** Sentinel-2 scene-classification classes 4, 5, 6 and 7 are kept; cloud shadows,
  clouds, cirrus, snow and defective pixels are discarded. Images must also have at least
  `MIN_VALID_FRACTION` (default 0.20) usable pixels inside the area. Scene cloud percentage is
  reported alongside the usable-observation count.
- **Indices:** NDVI = `(B8 − B4) / (B8 + B4)`. EVI =
  `2.5 × (B8 − B4) / (B8 + 6×B4 − 7.5×B2 + 1)`, with B8/B4/B2 divided by 10,000 before the
  calculation so the canonical `+1` applies to reflectance in the 0–1 range.
- **Composites:** monthly/season medians of clear observations. Each monthly record stores the
  number of contributing images, mean NDVI/EVI, usable-pixel fraction and scene cloud percentage.
  Current months are compared with the **same calendar months** in earlier years.
- **Rainfall:** CHIRPS daily values are summed to monthly totals and compared with earlier years
  of the same month. It is regional context at about 5.6 km, not a parcel measurement. Incomplete
  months are flagged.
- **Experimental signal:** an unsupervised Isolation Forest is fitted only on earlier same-season
  months from the selected area. Features are real NDVI, EVI and rainfall z-scores, a same-month
  NDVI trend slope and observation quality. It needs at least `MIN_VALID_OBSERVATIONS` historical
  months and two current months. Watch/elevated heuristics are the 75th/90th percentile of that
  area's own historical model scores. There are **no** training labels, accuracy scores,
  probabilities or validation results. The model has not been validated for Telangana.

If Earth Engine is unavailable or too few clear observations exist, the app shows “Insufficient
data” or a setup/data-quality message. No mock imagery, metrics or risk classes are substituted.

## Explicitly out of scope

- Camera, video recording, security/camera upload and similar future-product ideas.
- Confirmed degradation mapping, crop diagnosis, agronomy advice or SDG 15.3.1 reporting.
- Live weather, soil nutrient and planting-date values — the corresponding cards intentionally
  show “no data source configured” rather than invented numbers.
- A real 3D terrain view — the 2D/3D control explains that this is not available.
- Cloud deployment; everything runs locally.

## Data source links

- [Sentinel-2 SR Harmonized](https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_S2_SR_HARMONIZED)
- [CHIRPS v3 daily](https://developers.google.com/earth-engine/datasets/catalog/UCSB-CHC_CHIRPS_V3_DAILY_SAT)
- [FAO GAUL 2025 level 1](https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_SIMPLIFIED_500m_2025_level1)
- [FAO GAUL 2025 level 2](https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_SIMPLIFIED_500m_2025_level2)
- [UNCCD SDG 15.3.1 guidance](https://www.unccd.int/resources/unccd-library/good-practice-guidance-sustainable-development-goal-sdg-indicator-1531)
