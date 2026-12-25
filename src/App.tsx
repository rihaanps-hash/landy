import { useEffect, useMemo, useRef, useState } from 'react';
import L, { type Map as LeafletMap } from 'leaflet';

import { apiDelete, apiGet, apiPost, ensureAuth } from './api/client';
import type {
  Analysis,
  Boundaries,
  EeStatus,
  LayerName,
  Parcel,
  PolygonGeometry,
  SelectedArea,
  SidebarView,
} from './types';
import { approximateAreaHa, parseCoordinateInput, pointBox } from './lib/geo';
import { downloadDataTable, downloadReport } from './lib/export';
import { useLanguage } from './lib/language';
import {
  applyPreferences,
  loadPreferences,
  loadProfile,
  savePreferences,
  saveProfile,
  type Preferences,
  type Profile,
} from './lib/preferences';

import AreaFocus from './components/AreaFocus';
import BiomassTrend from './components/BiomassTrend';
import DataSources from './components/DataSources';
import FarmerFlow from './components/FarmerFlow';
import FieldOverview from './components/FieldOverview';
import MapPanel from './components/MapPanel';
import NdviLegend from './components/NdviLegend';
import OverlayPanel from './components/OverlayPanel';
import ReportView from './components/ReportView';
import Showcase from './components/Showcase';
import Sidebar from './components/Sidebar';
import SubSurface from './components/SubSurface';
import TopBar from './components/TopBar';
import WeatherIntelligence from './components/WeatherIntelligence';
import { CubeIcon, LocateIcon, MinusIcon, PlusIcon } from './components/Icons';

// The most recent finished November–February season. June–September is monsoon in
// Telangana, when clouds hide most Sentinel-2 scenes.
function defaultDates(today = new Date()): [string, string] {
  const endYear = today.getMonth() >= 2 ? today.getFullYear() : today.getFullYear() - 1;
  const lastDay = new Date(Date.UTC(endYear, 2, 0)).getUTCDate();
  return [`${endYear - 1}-11-01`, `${endYear}-02-${lastDay}`];
}

function readableError(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function reportTokenFromHash(): string | null {
  const match = window.location.hash.match(/^#report\/([A-Za-z0-9_-]+)$/);
  return match ? match[1] : null;
}

export default function App() {
  const [status, setStatus] = useState<EeStatus | null>(null);
  const [boundaries, setBoundaries] = useState<Boundaries | null>(null);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [sampleParcels, setSampleParcels] = useState<Parcel[]>([]);
  const [demoMode, setDemoMode] = useState(false);
  const [selectedParcel, setSelectedParcel] = useState<Parcel | null>(null);
  const [selectedArea, setSelectedArea] = useState<SelectedArea | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [history, setHistory] = useState<Analysis[]>([]);
  const [view, setView] = useState<SidebarView>('dashboard');
  const [simpleView, setSimpleView] = useState(true);
  const { language, setLanguage, t: tr } = useLanguage();
  const [showcase, setShowcase] = useState(false);
  const [activeLayer, setActiveLayer] = useState<LayerName>('true_color');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [startDate, setEndDateRaw] = useState(() => defaultDates()[0]);
  const [endDate, setEndDate] = useState(() => defaultDates()[1]);
  const [reportToken, setReportToken] = useState<string | null>(() => reportTokenFromHash());
  const [profile, setProfile] = useState<Profile>(() => loadProfile());
  const [preferences, setPreferences] = useState<Preferences>(() => {
    const stored = loadPreferences();
    applyPreferences(stored);
    return stored;
  });
  const mapRef = useRef<LeafletMap | null>(null);

  useEffect(() => {
    applyPreferences(preferences);
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  useEffect(() => {
    function syncHash() {
      setReportToken(reportTokenFromHash());
    }
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const eeStatus = await apiGet<EeStatus>('/api/status');
        if (!active) return;
        setStatus(eeStatus);
        // Sign in anonymously (or local mode) before loading private parcels.
        await ensureAuth(eeStatus as unknown as { supabase_url?: string; supabase_anon_key?: string; auth_required?: boolean });

        const [parcelPayload, samplePayload] = await Promise.all([
          apiGet<{ parcels: Parcel[] }>('/api/parcels'),
          apiGet<{ parcels: Parcel[] }>('/api/sample-parcels').catch(() => ({ parcels: [] as Parcel[] })),
        ]);
        if (!active) return;
        setParcels(parcelPayload.parcels);
        setSampleParcels(samplePayload.parcels);

        if (eeStatus.configured) {
          const result = await apiGet<Boundaries>('/api/boundaries');
          if (!active) return;
          setBoundaries(result);
          setSelectedArea({
            name: result.state.name,
            source: 'state',
            geometry: result.state.geometry as PolygonGeometry,
          });
        } else {
          // In sample mode, do NOT put sample parcels into the user's list or
          // select one automatically. The user chooses "See an example field"
          // explicitly in the simple view or under My parcels → Example fields.
          const ownFallback = parcelPayload.parcels[0] || null;
          if (ownFallback) {
            setSelectedParcel(ownFallback);
            setSelectedArea({ name: ownFallback.name, source: 'parcel', geometry: ownFallback.geometry });
          }
        }
      } catch (cause) {
        if (active) setError(readableError(cause, tr('dataFetchError')));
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

  async function refreshParcels(): Promise<Parcel[]> {
    const payload = await apiGet<{ parcels: Parcel[] }>('/api/parcels');
    setParcels(payload.parcels);
    setSelectedParcel((current) => {
      if (!current || current.source === 'sample') return current;
      return payload.parcels.find((parcel) => parcel.id === current.id) || null;
    });
    return payload.parcels;
  }

  async function selectParcel(parcel: Parcel) {
    const isSample = parcel.source === 'sample';
    setDemoMode(isSample);
    setSelectedParcel(parcel);
    setSelectedArea({ name: parcel.name, source: 'parcel', geometry: parcel.geometry });
    setAnalysis(null);
    setLoading(true);
    setError(null);
    try {
      const result = await apiGet<Analysis>(
        `/api/parcels/${parcel.id}/monitor?start=${startDate}&end=${endDate}`,
      );
      setAnalysis(result);
      setHistory((previous) => [result, ...previous].slice(0, 10));
      setActiveLayer('true_color');
      if (result.parcel) setSelectedParcel(result.parcel);
      if (!isSample) await refreshParcels();
    } catch (cause) {
      setError(readableError(cause, tr('dataFetchError')));
    } finally {
      setLoading(false);
    }
  }

  function toggleDemo() {
    if (demoMode) {
      setDemoMode(false);
      setSelectedParcel(null);
      setAnalysis(null);
      setNotice(tr('exampleViewOffNotice'));
      return;
    }
    const example = sampleParcels[0];
    if (example) void selectParcel(example);
    else setNotice(tr('noExampleFields'));
  }

  async function saveCurrentArea(name: string) {
    if (!selectedArea) return;
    try {
      const parcel = await apiPost<Parcel>('/api/parcels', {
        name,
        geometry: selectedArea.geometry,
        notes: '',
        source: selectedArea.source === 'parcel' ? 'drawn' : selectedArea.source,
      });
      setParcels((previous) => [parcel, ...previous]);
      setSelectedParcel(parcel);
      setNotice(`${tr('savedFieldNotice')} “${parcel.name}”. ${tr('fieldAdded').split('. ')[1]}`);
    } catch (cause) {
      setNotice(readableError(cause, tr('dataFetchError')));
    }
  }

  async function deleteParcel(parcel: Parcel) {
    try {
      await apiDelete(`/api/parcels/${parcel.id}`);
      setParcels((previous) => previous.filter((item) => item.id !== parcel.id));
      if (selectedParcel?.id === parcel.id) {
        setSelectedParcel(null);
        setSelectedArea(null);
        if (analysis?.parcel_id === parcel.id) setAnalysis(null);
      }
      setNotice(`Removed “${parcel.name}” and its notes, photos and reports.`);
    } catch (cause) {
      setNotice(readableError(cause, tr('dataFetchError')));
    }
  }

  async function analyze() {
    let area = selectedArea;
    if (!area && parcels.length > 0) {
      const fallback = parcels[0];
      area = { name: fallback.name, source: 'parcel', geometry: fallback.geometry };
      setSelectedParcel(fallback);
      setSelectedArea(area);
    }
    if (!area) {
      setNotice('Choose a district, draw your field, or pick a saved field first.');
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
        parcelId: selectedParcel?.id,
      });
      setAnalysis(result);
      setHistory((previous) => [result, ...previous].slice(0, 10));
      setActiveLayer('true_color');
      setShowcase(false);
      setView('dashboard');
      if (result.parcel) setSelectedParcel(result.parcel);
      if (result.parcel_id) await refreshParcels();
    } catch (cause) {
      setError(readableError(cause, tr('dataFetchError')));
    } finally {
      setLoading(false);
    }
  }

  function chooseSearchArea(area: SelectedArea, message: string) {
    setSelectedParcel(null);
    setSelectedArea(area);
    setAnalysis(null);
    setNotice(message);
  }

  function handleSearch() {
    const coordinates = parseCoordinateInput(search);
    if (coordinates) {
      chooseSearchArea(
        {
          name: `Coordinates ${coordinates[0].toFixed(3)}, ${coordinates[1].toFixed(3)}`,
          source: 'search',
          geometry: pointBox(coordinates[0], coordinates[1]),
        },
        'Chose a small area around those coordinates. Draw your field on the map for the exact boundary.',
      );
      return;
    }
    const query = search.trim().toLocaleLowerCase();
    const district = boundaries?.districts.find((item) => item.name.toLocaleLowerCase().includes(query));
    if (district) {
      chooseSearchArea(
        {
          name: district.name,
          source: 'district',
          geometry: district.geometry as PolygonGeometry,
        },
        `Selected ${district.name}.`,
      );
      return;
    }
    setNotice('No district found. Pick one from the district list, or type coordinates as “lat, lon”.');
  }

  function fitToArea() {
    if (!mapRef.current || !selectedArea) {
      setNotice('No area chosen to zoom to.');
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

  if (reportToken) {
    return (
      <ReportView
        token={reportToken}
        onClose={() => {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
          setReportToken(null);
        }}
      />
    );
  }

  if (simpleView) {
    return (
      <FarmerFlow
        language={language}
        onLanguage={setLanguage}
        parcels={parcels}
        sampleParcels={sampleParcels}
        selectedParcel={selectedParcel}
        onSelectParcel={(parcel) => void selectParcel(parcel)}
        analysis={analysis}
        status={status}
        loading={loading}
        error={error}
        onCheck={() => {
          if (selectedParcel) void selectParcel(selectedParcel);
        }}
        onMoreDetails={() => setSimpleView(false)}
        onMarkOnMap={() => {
          setSimpleView(false);
          setView('dashboard');
          setShowcase(false);
          setNotice('Draw your field on the map, then save it under My fields.');
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        active={view}
        language={language}
        onSelect={(next) => {
          setView(next);
          setShowcase(false);
        }}
      />
      <div className="workspace">
        <TopBar
          language={language}
          onLanguage={setLanguage}
          onSimpleView={() => {
            setSimpleView(true);
            setView('dashboard');
            setShowcase(false);
          }}
          search={search}
          onSearchChange={setSearch}
          onSearch={handleSearch}
          startDate={startDate}
          endDate={endDate}
          onStartDate={setEndDateRaw}
          onEndDate={setEndDate}
          onAnalyze={analyze}
          status={status}
          analysis={analysis}
          selectedArea={selectedArea}
          loading={loading}
          onShowcase={() => setShowcase((value) => !value)}
          showcase={showcase}
          profile={profile}
          theme={preferences.theme}
          onToggleTheme={() =>
            setPreferences((current) => ({
              ...current,
              theme: current.theme === 'dark' ? 'light' : 'dark',
            }))
          }
          onOpenProfile={() => {
            setView('profile');
            setShowcase(false);
          }}
        />

        {showcase ? (
          <Showcase status={status} onOpenDashboard={() => setShowcase(false)} />
        ) : (
          <div className="dashboard-stage">
            {status && !status.configured && (
              <div className="setup-banner sample-banner" role="status">
                <strong>{tr('sampleBanner')}.</strong>
                <span>{tr('sampleBannerDetail')}</span>
              </div>
            )}
            {error && (
              <div className="error-banner" role="alert">
                <strong>{tr('errorTitle')}.</strong> {error}
              </div>
            )}

            <MapPanel
              boundaries={boundaries}
              selectedArea={selectedArea}
              onSelectArea={(area) => {
                setSelectedParcel(null);
                setSelectedArea(area);
                setAnalysis(null);
                setNotice(`Chose ${area.name}. Press Check this area to see satellite pictures.`);
              }}
              onClearArea={() => {
                setSelectedParcel(null);
                setSelectedArea(null);
                setAnalysis(null);
                setNotice('Cleared the chosen area.');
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
                onClick={() => setNotice('Only a flat map is available here.')}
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
                parcels={parcels}
                sampleParcels={sampleParcels}
                demoMode={demoMode}
                onToggleDemo={toggleDemo}
                selectedParcel={selectedParcel}
                selectedArea={selectedArea}
                loading={loading}
                onSelectParcel={(parcel) => void selectParcel(parcel)}
                onSaveParcel={saveCurrentArea}
                onDeleteParcel={deleteParcel}
                onRefreshParcels={async () => {
                  await refreshParcels();
                }}
                onNotify={setNotice}
                profile={profile}
                preferences={preferences}
                onSaveProfile={setProfile}
                onPreferencesChange={setPreferences}
              />
            )}
          </div>
        )}

        {notice && <div className="toast" role="status">{notice}</div>}
      </div>
    </div>
  );
}
