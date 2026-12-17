import type {
  Analysis,
  Boundaries,
  EeStatus,
  LayerName,
  Parcel,
  SelectedArea,
  SidebarView,
} from '../types';
import { apiUrl } from '../api/client';
import { formatDate, formatNumber, signalClass } from '../lib/format';
import type { Preferences, Profile } from '../lib/preferences';
import ResultPanel from './ResultPanel';
import ParcelsPanel from './ParcelsPanel';
import NotebookPanel from './NotebookPanel';
import ReportsPanel from './ReportsPanel';
import RestorationPanel from './RestorationPanel';
import ProfilePanel from './ProfilePanel';
import AdminAccess from './AdminAccess';
import { CloseIcon } from './Icons';

interface Props {
  view: Exclude<SidebarView, 'dashboard'>;
  onClose: () => void;
  analysis: Analysis | null;
  history: Analysis[];
  status: EeStatus | null;
  boundaries: Boundaries | null;
  activeLayer: LayerName;
  onActiveLayer: (layer: LayerName) => void;
  onRestore: (analysis: Analysis) => void;
  onAnalyze: () => void;
  onExportCsv: () => void;
  onExportReport: () => void;
  parcels: Parcel[];
  selectedParcel: Parcel | null;
  selectedArea: SelectedArea | null;
  loading: boolean;
  onSelectParcel: (parcel: Parcel) => void;
  onSaveParcel: (name: string) => Promise<void>;
  onDeleteParcel: (parcel: Parcel) => Promise<void>;
  onRefreshParcels: () => Promise<void>;
  onNotify: (message: string) => void;
  profile: Profile;
  preferences: Preferences;
  onSaveProfile: (profile: Profile) => void;
  onPreferencesChange: (preferences: Preferences) => void;
}

const LAYERS: { key: LayerName; label: string; description: string }[] = [
  { key: 'true_color', label: 'True colour', description: 'Cloud-masked Sentinel-2 median composite (B4, B3, B2).' },
  { key: 'ndvi', label: 'NDVI', description: '(B8 − B4) / (B8 + B4), median of clear observations.' },
  { key: 'evi', label: 'EVI', description: '2.5 × (B8 − B4) / (B8 + 6B4 − 7.5B2 + 1), scaled reflectance.' },
  { key: 'anomaly', label: 'Vegetation anomaly', description: 'NDVI difference from the same-season historical baseline.' },
];

const TITLES: Record<Exclude<SidebarView, 'dashboard'>, string> = {
  profile: 'My profile',
  parcels: 'My parcels',
  notebook: 'Field notebook',
  reports: 'Incident reports',
  restoration: 'Restoration progress',
  layers: 'Map layers',
  analysis: 'Analysis results',
  history: 'Session history',
  settings: 'Local setup',
};

export default function OverlayPanel(props: Props) {
  const { view, onClose } = props;
  return (
    <aside className={`overlay-panel overlay-${view}`} aria-label={TITLES[view]}>
      <div className="overlay-head">
        <h2>{TITLES[view]}</h2>
        <button type="button" className="icon-button" aria-label="Close panel" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="overlay-body">
        {view === 'profile' && (
          <ProfilePanel
            profile={props.profile}
            preferences={props.preferences}
            onSaveProfile={props.onSaveProfile}
            onPreferencesChange={props.onPreferencesChange}
            onNotify={props.onNotify}
          />
        )}

        {view === 'analysis' && (
          <ResultPanel
            analysis={props.analysis}
            onAnalyze={props.onAnalyze}
            onExportCsv={props.onExportCsv}
            onExportReport={props.onExportReport}
          />
        )}

        {view === 'parcels' && (
          <ParcelsPanel
            parcels={props.parcels}
            selectedParcel={props.selectedParcel}
            selectedArea={props.selectedArea}
            analysis={props.analysis}
            loading={props.loading}
            onSelect={props.onSelectParcel}
            onSaveArea={props.onSaveParcel}
            onDelete={props.onDeleteParcel}
            onRefresh={props.onRefreshParcels}
            onNotify={props.onNotify}
          />
        )}

        {view === 'notebook' && (
          <NotebookPanel parcel={props.selectedParcel} onNotify={props.onNotify} />
        )}

        {view === 'reports' && (
          <ReportsPanel parcel={props.selectedParcel} onNotify={props.onNotify} />
        )}

        {view === 'restoration' && (
          <RestorationPanel parcel={props.selectedParcel} onNotify={props.onNotify} />
        )}

        {view === 'layers' && (
          <div className="layers-list">
            {!props.analysis && (
              <p className="empty-state">Run an analysis to generate real Earth Engine map layers.</p>
            )}
            {props.analysis?.sample && (
              <p className="panel-footnote warning-text">
                Sample mode does not fabricate satellite map tiles. Layers become available when Earth
                Engine is configured.
              </p>
            )}
            {LAYERS.map((layer) => {
              const available = Boolean(props.analysis?.map_layers[layer.key]);
              return (
                <label key={layer.key} className={`layer-option ${available ? '' : 'is-disabled'}`}>
                  <input
                    type="radio"
                    name="map-layer"
                    checked={props.activeLayer === layer.key}
                    disabled={!available}
                    onChange={() => props.onActiveLayer(layer.key)}
                  />
                  <span>
                    <strong>{layer.label}</strong>
                    <small>{layer.description}</small>
                    {!available && <small>Unavailable until a live analysis completes</small>}
                  </span>
                </label>
              );
            })}
            {props.analysis && (
              <p className="panel-footnote">
                Imagery: Sentinel-2 L2A (Copernicus / ESA) via Earth Engine · latest clear
                observation {formatDate(props.analysis.measured.latest_observation?.date)}.
                {props.boundaries ? ' Boundaries: FAO GAUL 2025 simplified 500 m.' : ''}
              </p>
            )}
          </div>
        )}

        {view === 'history' && (
          <div className="history-list">
            {props.history.length === 0 && (
              <p className="empty-state">No analyses have been run in this session.</p>
            )}
            {props.history.map((item, index) => (
              <button
                type="button"
                key={`${item.area.name}-${item.generated_at}-${index}`}
                className="history-item"
                onClick={() => props.onRestore(item)}
              >
                <strong>{item.area.name}</strong>
                <span>{formatNumber(item.area.area_ha, 1)} ha · {item.range.effective.start} to {item.range.effective.end}</span>
                <span className={`chip ${signalClass(item.experimental.level)}`}>{item.experimental.label}</span>
                {item.sample && <span className="chip">SAMPLE</span>}
              </button>
            ))}
          </div>
        )}

        {view === 'settings' && (
          <div className="settings-panel">
            <AdminAccess onNotify={props.onNotify} />
            <div className={`setup-state ${props.status?.configured ? 'is-ready' : 'is-offline'}`}>
              <strong>{props.status?.configured ? 'Earth Engine connected' : 'Sample data mode'}</strong>
              <p>{props.status?.message || 'Checking local status…'}</p>
            </div>
            <h3>Local setup</h3>
            <ol className="plain-list numbered">
              {(props.status?.setup_steps || []).map((step) => <li key={step}>{step}</li>)}
            </ol>
            <h3>Configuration</h3>
            <dl className="evidence-list">
              <div><dt>Frontend API URL</dt><dd>{apiUrl('/api/status')}</dd></div>
              <div><dt>EE project ID</dt><dd>{props.status?.project_id || 'Not set'}</dd></div>
              <div><dt>Credentials file present</dt><dd>{props.status?.credentials_file_present ? 'Yes' : 'No'}</dd></div>
              <div><dt>Service account</dt><dd>{props.status?.service_account_configured ? 'Configured' : 'Not configured'}</dd></div>
              <div><dt>Storage</dt><dd>{props.status?.storage || 'Local SQLite + uploads'}</dd></div>
            </dl>
            <p className="panel-footnote">
              Credentials stay in the backend environment. They are never sent to the browser,
              stored in source control, or shown in this panel. Saved parcels, field notes,
              photos and reports are private to this local instance.
            </p>
            <h3>Datasets used</h3>
            <ul className="plain-list">
              {(props.status?.datasets || []).map((dataset) => <li key={dataset}><code>{dataset}</code></li>)}
            </ul>
            <p className="panel-footnote">
              Minimum usable observations, history length and cloud-mask thresholds are read from
              the backend .env file. No accuracy scores or validation results are claimed.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
