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
import { signalClass } from '../lib/format';
import type { Preferences, Profile } from '../lib/preferences';
import type { FarmerText } from '../lib/i18n';
import { formatLocalDate, formatLocalNumber } from '../lib/i18n';
import { useLanguage } from '../lib/language';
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
  sampleParcels: Parcel[];
  demoMode: boolean;
  onToggleDemo: () => void;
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

const LAYERS: { key: LayerName; label: FarmerText; description: FarmerText }[] = [
  { key: 'true_color', label: 'trueColorLayer', description: 'trueColorDesc' },
  { key: 'ndvi', label: 'ndviLayer', description: 'ndviDesc' },
  { key: 'evi', label: 'eviLayer', description: 'eviDesc' },
  { key: 'anomaly', label: 'anomalyLayer', description: 'anomalyDesc' },
];

const TITLES: Record<Exclude<SidebarView, 'dashboard'>, FarmerText> = {
  profile: 'navProfile',
  parcels: 'navParcels',
  notebook: 'navNotebook',
  reports: 'navReports',
  restoration: 'navRestoration',
  layers: 'navLayers',
  analysis: 'mainChecks',
  history: 'navHistory',
  settings: 'navSettings',
};

export default function OverlayPanel(props: Props) {
  const { view, onClose } = props;
  const { language, t: tr } = useLanguage();
  const title = tr(TITLES[view]);
  return (
    <aside className={`overlay-panel overlay-${view}`} aria-label={title}>
      <div className="overlay-head">
        <h2>{title}</h2>
        <button type="button" className="icon-button" aria-label={tr('close')} onClick={onClose}>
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
            sampleParcels={props.sampleParcels}
            demoMode={props.demoMode}
            onToggleDemo={props.onToggleDemo}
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
              <p className="empty-state">{tr('checkArea')} — {tr('chooseFirst')}</p>
            )}
            {props.analysis?.sample && (
              <p className="panel-footnote warning-text">
                {tr('sampleWarning')}. {tr('signalOnly')}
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
                    <strong>{tr(layer.label)}</strong>
                    <small>{tr(layer.description)}</small>
                    {!available && <small>{tr('statusNoImage')}</small>}
                  </span>
                </label>
              );
            })}
            {props.analysis && (
              <p className="panel-footnote">
                {tr('layersFootnote')} {tr('latestClearPicture')}{' '}
                {formatLocalDate(props.analysis.measured.latest_observation?.date, language)}.
              </p>
            )}
          </div>
        )}

        {view === 'history' && (
          <div className="history-list">
            {props.history.length === 0 && (
              <p className="empty-state">{tr('statusNotChecked')}.</p>
            )}
            {props.history.map((item, index) => (
              <button
                type="button"
                key={`${item.area.name}-${item.generated_at}-${index}`}
                className="history-item"
                onClick={() => props.onRestore(item)}
              >
                <strong>{item.area.name}</strong>
                <span>{formatLocalNumber(language, item.area.area_ha, 1)} {tr('areaUnitShort')} · {item.range.effective.start} – {item.range.effective.end}</span>
                <span className={`chip ${signalClass(item.experimental.level)}`}>{item.experimental.label}</span>
                {item.sample && <span className="chip">{tr('sampleChip')}</span>}
              </button>
            ))}
          </div>
        )}

        {view === 'settings' && (
          <div className="settings-panel">
            <AdminAccess onNotify={props.onNotify} />
            <div className={`setup-state ${props.status?.configured ? 'is-ready' : 'is-offline'}`}>
              <strong>{props.status?.configured ? tr('serverConnected') : tr('sampleBanner')}</strong>
              <p>{props.status?.message || tr('checkingStatus')}</p>
            </div>
            {props.status?.setup_steps && props.status.setup_steps.length > 0 && (
              <>
                <h3>{tr('setupTitle')}</h3>
                <ol className="plain-list numbered">
                  {props.status.setup_steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              </>
            )}
            <h3>{tr('connectionDetails')}</h3>
            <dl className="evidence-list">
              <div><dt>{tr('apiUrlLabel')}</dt><dd>{apiUrl('/api/status')}</dd></div>
              <div><dt>{tr('projectIdLabel')}</dt><dd>{props.status?.project_id || tr('dateUnavailable')}</dd></div>
              <div><dt>{tr('loginFilePresent')}</dt><dd>{props.status?.credentials_file_present ? tr('yes') : tr('no')}</dd></div>
              <div><dt>{tr('serviceAccountLabel')}</dt><dd>{props.status?.service_account_configured ? tr('configured') : tr('notConnected')}</dd></div>
              <div><dt>{tr('storageLabel')}</dt><dd>{props.status?.storage || '—'}</dd></div>
            </dl>
            <p className="panel-footnote">{tr('privacyNote')}</p>
            {props.status?.datasets && props.status.datasets.length > 0 && (
              <>
                <h3>{tr('datasetsUsedLabel')}</h3>
                <ul className="plain-list">
                  {props.status.datasets.map((dataset) => <li key={dataset}><code>{dataset}</code></li>)}
                </ul>
              </>
            )}
            <p className="panel-footnote">{tr('thresholdsNote')}</p>
          </div>
        )}
      </div>
    </aside>
  );
}
