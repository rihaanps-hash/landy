import { useEffect, useMemo, useRef, useState } from 'react';
import L, { type Map as LeafletMap } from 'leaflet';

import { apiGet, apiPost } from './api/client';
import type {
  Analysis,
  Boundaries,
  EeStatus,
  LayerName,
  PolygonGeometry,
  SelectedArea,
  SidebarView,
} from './types';
import { approximateAreaHa, parseCoordinateInput, pointBox } from './lib/geo';
import { downloadDataTable, downloadReport } from './lib/export';

import AreaFocus from './components/AreaFocus';
import BiomassTrend from './components/BiomassTrend';
import DataSources from './components/DataSources';
import FieldOverview from './components/FieldOverview';
import MapPanel from './components/MapPanel';
import NdviLegend from './components/NdviLegend';
import OverlayPanel from './components/OverlayPanel';
import Showcase from './components/Showcase';
import Sidebar from './components/Sidebar';
import SubSurface from './components/SubSurface';
import TopBar from './components/TopBar';
import WeatherIntelligence from './components/WeatherIntelligence';
import { CubeIcon, LocateIcon, MinusIcon, PlusIcon } from './components/Icons';

function defaultDates(): [string, string] {
  const year = new Date().getFullYear() - 1;
  return [`${year}-06-01`, `${year}-09-30`];
}

function readableError(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong while retrieving data.';
}

export default function App() {
  const [status, setStatus] = useState<EeStatus | null>(null);
  const [boundaries, setBoundaries] = useState<Boundaries | null>(null);
  const [selectedArea, setSelectedArea] = useState<SelectedArea | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [history, setHistory] = useState<Analysis[]>([]);
  const [view, setView] = useState<SidebarView>('dashboard');
  const [showcase, setShowcase] = useState(false);
  const [activeLayer, setActiveLayer] = useState<LayerName>('true_color');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [startDate, setEndDateRaw] = useState(() => defaultDates()[0]);
  const [endDate, setEndDate] = useState(() => defaultDates()[1]);
  const mapRef = useRef<LeafletMap | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const eeStatus = await apiGet<EeStatus>('/api/status');
        if (!active) return;
        setStatus(eeStatus);
        if (eeStatus.configured) {
          const result = await apiGet<Boundaries>('/api/boundaries');
          if (!active) return;
          setBoundaries(result);
          setSelectedArea({
            name: result.state.name,
            source: 'state',
            geometry: result.state.geometry as PolygonGeometry,
          });
        }
      } catch (cause) {
        if (active) setError(readableError(cause));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const areaShare = useMemo(() => {
    if (!boundaries || !selectedArea) return null;
    const stateArea = approximateAreaHa(boundaries.state.geometry as PolygonGeometry);
    const area = approximateAreaHa(selectedArea.geometry);
    return stateArea > 0 ? Math.min(1, area / stateArea) : null;
  }, [boundaries, selectedArea]);

  async function analyze() {
    if (!status?.configured) {
      setNotice('Earth Engine is not configured. Follow the setup steps in README.md first.');
      return;
    }
    let area = selectedArea;
    if (!area && boundaries) {
      area = {
        name: boundaries.state.name,
        source: 'state',
        geometry: boundaries.state.geometry as PolygonGeometry,
      };
      setSelectedArea(area);
    }
    if (!area) {
      setNotice('Select a district or draw an area first.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await apiPost<Analysis>('/api/analyze', {
        geometry: area.geometry,
        startDate,
        endDate,
        areaName: area.name,
      });
      setAnalysis(result);
      setHistory((previous) => [result, ...previous].slice(0, 10));
      setActiveLayer('true_color');
      setShowcase(false);
      setView('dashboard');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setLoading(false);
    }
  }

  function handleSearch() {
    const coordinates = parseCoordinateInput(search);
    if (coordinates) {
      setSelectedArea({
        name: `Coordinates ${coordinates[0].toFixed(3)}, ${coordinates[1].toFixed(3)}`,
        source: 'search',
        geometry: pointBox(coordinates[0], coordinates[1]),
      });
      setNotice('Area set to a small box around the coordinates. Draw a polygon for a precise area.');
      return;
    }
    const query = search.trim().toLocaleLowerCase();
    const district = boundaries?.districts.find((item) => item.name.toLocaleLowerCase().includes(query));
    if (district) {
      setSelectedArea({
        name: district.name,
        source: 'district',
        geometry: district.geometry as PolygonGeometry,
      });
      setNotice(`Selected ${district.name}.`);
      return;
    }
    setNotice('No district matched. Use the district selector or enter coordinates as “lat, lon”.');
  }

  function fitToArea() {
    if (!mapRef.current || !selectedArea) {
      setNotice('No area selected to zoom to.');
      return;
    }
    const shape = L.geoJSON(selectedArea.geometry as GeoJSON.GeoJsonObject).addTo(mapRef.current);
    mapRef.current.fitBounds(shape.getBounds(), { padding: [60, 60], maxZoom: 13 });
    shape.remove();
  }

  function mapZoom(direction: 'in' | 'out') {
    const map = mapRef.current;
    if (!map) return;
    if (direction === 'in') map.zoomIn();
    else map.zoomOut();
  }

  const overlayView = view !== 'dashboard' && !showcase ? view : null;

  return (
    <div className="app-shell">
      <Sidebar
        active={view}
        onSelect={(next) => {
          setView(next);
          setShowcase(false);
        }}
      />
      <div className="workspace">
        <TopBar
          search={search}
          onSearchChange={setSearch}
          onSearch={handleSearch}
          startDate={startDate}
          endDate={endDate}
          onStartDate={setEndDateRaw}
          onEndDate={setEndDate}
          onAnalyze={analyze}
          status={status}
          selectedArea={selectedArea}
          loading={loading}
          onShowcase={() => setShowcase((value) => !value)}
          showcase={showcase}
        />

        {showcase ? (
          <Showcase status={status} onOpenDashboard={() => setShowcase(false)} />
        ) : (
          <div className="dashboard-stage">
            {!status?.configured && (
              <div className="setup-banner" role="status">
                <strong>Earth Engine setup required.</strong>
                <span>
                  No imagery or metrics are shown until the local backend is connected. See README.md
                  for Cloud project, authentication and EE_PROJECT_ID steps.
                </span>
              </div>
            )}
            {error && (
              <div className="error-banner" role="alert">
                <strong>Data request failed.</strong> {error}
              </div>
            )}

            <MapPanel
              boundaries={boundaries}
              selectedArea={selectedArea}
              onSelectArea={(area) => {
                setSelectedArea(area);
                setNotice(`${area.name} selected. Run an analysis to retrieve data.`);
              }}
              onClearArea={() => {
                setSelectedArea(null);
                setNotice('Area selection cleared.');
              }}
              analysis={analysis}
              activeLayer={activeLayer}
              externalMapRef={mapRef}
              onNotice={setNotice}
            />

            <div className="panel-rail left-rail" aria-label="Field panels">
              <FieldOverview analysis={analysis} selectedArea={selectedArea} areaShare={areaShare} />
              <BiomassTrend analysis={analysis} />
              <SubSurface />
            </div>

            <div className="panel-rail right-rail" aria-label="Context panels">
              <WeatherIntelligence analysis={analysis} />
              <AreaFocus selectedArea={selectedArea} analysis={analysis} />
              <NdviLegend />
              <DataSources sources={analysis?.data_sources} />
            </div>

            <div className="map-controls" aria-label="Map controls">
              <button type="button" aria-label="Zoom in" onClick={() => mapZoom('in')}><PlusIcon /></button>
              <button type="button" aria-label="Zoom out" onClick={() => mapZoom('out')}><MinusIcon /></button>
              <button type="button" aria-label="Zoom to selected area" onClick={fitToArea}><LocateIcon /></button>
              <button
                type="button"
                aria-label="Toggle 2D or 3D view"
                onClick={() => setNotice('3D terrain is not available in this prototype; the map stays in 2D.')}
              >
                <CubeIcon />
              </button>
            </div>

            {overlayView && (
              <OverlayPanel
                view={overlayView}
                onClose={() => setView('dashboard')}
                analysis={analysis}
                history={history}
                status={status}
                boundaries={boundaries}
                activeLayer={activeLayer}
                onActiveLayer={setActiveLayer}
                onRestore={(item) => {
                  setAnalysis(item);
                  setSelectedArea({ name: item.area.name, geometry: item.area.geometry, source: 'drawn' });
                  setView('dashboard');
                }}
                onAnalyze={analyze}
                onExportCsv={() => analysis && downloadDataTable(analysis)}
                onExportReport={() => analysis && downloadReport(analysis)}
              />
            )}
          </div>
        )}

        {notice && <div className="toast" role="status">{notice}</div>}
      </div>
    </div>
  );
}
