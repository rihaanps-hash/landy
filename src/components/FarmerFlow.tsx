import type { Analysis, EeStatus, Parcel } from '../types';
import {
  LANGUAGES,
  formatArea,
  formatLocalDate,
  formatLocalNumber,
  t,
  translateClass,
  type FarmerText,
  type Language,
} from '../lib/i18n';

interface Props {
  language: Language;
  onLanguage: (language: Language) => void;
  parcels: Parcel[];
  sampleParcels: Parcel[];
  selectedParcel: Parcel | null;
  onSelectParcel: (parcel: Parcel) => void;
  analysis: Analysis | null;
  status: EeStatus | null;
  loading: boolean;
  error: string | null;
  onCheck: () => void;
  onMoreDetails: () => void;
  onMarkOnMap: () => void;
}

const ACRES_PER_HECTARE = 2.4710538147;

function plainVerdict(analysis: Analysis): { key: FarmerText; className: string } {
  const level = analysis.experimental?.level;
  const latest = analysis.imagery?.latest_date || analysis.measured.latest_observation?.date;
  const clearCount = analysis.imagery?.usable_image_count ?? analysis.measured.clear_observation_count ?? 0;
  const alerts = analysis.alerts?.count ?? 0;

  if (!latest || clearCount === 0) return { key: 'noClearImage', className: 'is-wait' };
  if (level === 'insufficient' || clearCount < 3) return { key: 'signalNotEnough', className: 'is-wait' };
  if (level === 'elevated' || level === 'watch' || alerts > 0) {
    return { key: 'signalChanged', className: 'is-check' };
  }
  if (level === 'low') return { key: 'signalNoBigChange', className: 'is-calm' };
  return { key: 'signalNotEnough', className: 'is-wait' };
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="farmer-fact">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export default function FarmerFlow({
  language,
  onLanguage,
  parcels,
  sampleParcels,
  selectedParcel,
  onSelectParcel,
  analysis,
  status,
  loading,
  error,
  onCheck,
  onMoreDetails,
  onMarkOnMap,
}: Props) {
  const latestDate = analysis?.imagery?.latest_date || analysis?.measured.latest_observation?.date || null;
  const currentRows = (analysis?.measured.records || []).filter((row) => row.is_current && row.ndvi !== null);
  const ndvi = (currentRows.length ? currentRows : (analysis?.measured.records || []).filter((row) => row.ndvi !== null))
    .slice(-1)[0]?.ndvi ?? null;
  const biggestChange = [...(analysis?.landcover?.change || [])].sort(
    (a, b) => Math.abs(b.delta) - Math.abs(a.delta),
  )[0];
  const latestRain = [...(analysis?.rainfall?.monthly || [])]
    .reverse()
    .find((row) => row.mm !== null);
  const verdict = analysis ? plainVerdict(analysis) : null;
  const isSampleResult = Boolean(analysis?.sample || status?.mode === 'sample');

  return (
    <div className="farmer-flow">
      <header className="farmer-head">
        <div className="farmer-head-top">
          <div className="farmer-brand">LANDY <span>{t(language, 'simpleView')}</span></div>
          <div className="language-row" role="group" aria-label={t(language, 'language')}>
            {LANGUAGES.map((item) => (
              <button
                key={item.code}
                type="button"
                className={`language-button ${language === item.code ? 'is-active' : ''}`}
                aria-pressed={language === item.code}
                onClick={() => onLanguage(item.code)}
              >
                {item.native}
              </button>
            ))}
          </div>
        </div>
        <h1>{t(language, 'title')}</h1>
        <p className="farmer-subtitle">{t(language, 'subtitle')}</p>
      </header>

      <main className="farmer-main">
        <section className="farmer-card" aria-labelledby="farmer-step-1">
          <h2 id="farmer-step-1">{t(language, 'stepChoose')}</h2>
          <p className="farmer-hint">{t(language, 'stepChooseHint')}</p>
          {parcels.length === 0 && <p className="farmer-empty">{t(language, 'noFields')}</p>}
          <div className="farmer-field-list">
            {parcels.map((parcel) => {
              const acres = parcel.area_ha * ACRES_PER_HECTARE;
              const selected = selectedParcel?.id === parcel.id && selectedParcel.source !== 'sample';
              return (
                <button
                  key={parcel.id}
                  type="button"
                  className={`farmer-field ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => onSelectParcel(parcel)}
                >
                  <span className="farmer-field-name">{parcel.name}</span>
                  <span className="farmer-field-meta">{formatArea(acres, acres * 40, language)}</span>
                </button>
              );
            })}
          </div>
          <div className="farmer-secondary-actions">
            <button type="button" className="farmer-outline" onClick={onMarkOnMap}>
              {t(language, 'markField')}
            </button>
            {sampleParcels[0] && (
              <button
                type="button"
                className={`farmer-outline ${selectedParcel?.source === 'sample' ? 'is-selected' : ''}`}
                onClick={() => onSelectParcel(sampleParcels[0])}
              >
                {t(language, 'exampleField')}
              </button>
            )}
          </div>
          {selectedParcel?.source === 'sample' && (
            <p className="farmer-example-note">
              <strong>{t(language, 'exampleBadge')}</strong> · {t(language, 'exampleChosen')}
            </p>
          )}
        </section>

        <section className="farmer-card farmer-check-card" aria-labelledby="farmer-step-2">
          <h2 id="farmer-step-2">2. {t(language, 'checkLand')}</h2>
          <button
            type="button"
            className="farmer-primary"
            onClick={onCheck}
            disabled={!selectedParcel || loading}
          >
            {loading ? t(language, 'checking') : t(language, 'checkLand')}
          </button>
          {!selectedParcel && <p className="farmer-hint">{t(language, 'chooseFirst')}</p>}
        </section>

        {error && (
          <section className="farmer-card farmer-error" role="alert">
            <strong>{t(language, 'errorTitle')}</strong>
            <p>{error}</p>
            <button type="button" className="farmer-outline" onClick={onCheck}>
              {t(language, 'tryAgain')}
            </button>
          </section>
        )}

        <section className="farmer-card farmer-result" aria-labelledby="farmer-step-3">
          <h2 id="farmer-step-3">3. {t(language, 'resultTitle')}</h2>
          {isSampleResult && (
            <p className="farmer-sample-banner" role="status">{t(language, 'sampleWarning')}</p>
          )}
          {verdict ? (
            <div className={`farmer-verdict ${verdict.className}`} role="status">
              {t(language, verdict.key)}
            </div>
          ) : (
            <p className="farmer-hint">{loading ? t(language, 'checking') : t(language, 'chooseFirst')}</p>
          )}
          {analysis && (
            <>
              <div className="farmer-facts">
                <Fact label={t(language, 'latestImage')} value={formatLocalDate(latestDate, language)} />
                <Fact
                  label={t(language, 'greenness')}
                  value={ndvi === null ? t(language, 'dateUnavailable') : formatLocalNumber(language, ndvi, 2)}
                />
                <Fact
                  label={t(language, 'landChange')}
                  value={
                    biggestChange
                      ? `${translateClass(language, biggestChange.class_name)} ${
                          biggestChange.delta >= 0 ? '+' : ''
                        }${formatLocalNumber(language, biggestChange.delta * 100, 1)}%`
                      : t(language, 'dateUnavailable')
                  }
                />
                <Fact
                  label={t(language, 'rain')}
                  value={
                    latestRain?.mm !== null && latestRain?.mm !== undefined
                      ? `${formatLocalNumber(language, latestRain.mm, 0)} ${t(language, 'rainValue')}`
                      : t(language, 'dateUnavailable')
                  }
                />
              </div>
              <p className="farmer-disclaimer">{t(language, 'notProof')}</p>
              {selectedParcel?.source === 'sample' && (
                <p className="farmer-disclaimer">{t(language, 'exampleIsReadOnly')}</p>
              )}
            </>
          )}
        </section>
      </main>

      <footer className="farmer-foot">
        <p>{t(language, 'footer')}</p>
        <button type="button" className="farmer-details" onClick={onMoreDetails}>
          {t(language, 'moreDetails')} →
        </button>
      </footer>
    </div>
  );
}
