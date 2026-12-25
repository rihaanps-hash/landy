import type { Analysis } from '../types';
import { formatLocalDate, formatLocalNumber, formatLocalSigned, translateClass } from '../lib/i18n';
import { useLanguage } from '../lib/language';

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="feature-fact">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export default function MonitoringDetails({ analysis }: { analysis: Analysis }) {
  const { language, t: tr } = useLanguage();
  const imagery = analysis.imagery;
  const comparison = analysis.comparison;
  const landcover = analysis.landcover;
  const climate = analysis.climate;
  const forest = analysis.forest;
  const fire = analysis.fire;
  const soil = analysis.soil;
  const terrain = analysis.terrain;
  const forecast = analysis.forecast;
  const alerts = analysis.alerts;
  const confidence = analysis.confidence || imagery?.confidence;
  const observationDates = imagery?.observation_dates || [];
  const classes = (landcover?.classes || []).slice(0, 5);
  const changes = (landcover?.change || []).slice(0, 5);
  const sample = Boolean(analysis.sample);

  const date = (value: string | null | undefined) => formatLocalDate(value, language);
  const num = (value: number | null | undefined, digits = 2) =>
    value === null || value === undefined ? '—' : formatLocalNumber(language, value, digits);

  return (
    <div className="feature-stack">
      {sample && (
        <div className="sample-note" role="status">
          <strong>{tr('sampleWarning')}</strong>
          <span>{analysis.sample_notice || tr('sampleBannerDetail')}</span>
        </div>
      )}

      <section className="feature-card">
        <div className="feature-head">
          <h3>{tr('satellitePictures')}</h3>
          <span className="chip">{sample ? tr('sampleChip') : tr('liveChip')}</span>
        </div>
        <div className="feature-facts">
          <Fact label={tr('latestClearPicture')} value={date(imagery?.latest_date)} />
          <Fact label={tr('cloudInLatest')} value={imagery?.cloud_percentage != null ? `${num(imagery.cloud_percentage, 0)}%` : '—'} />
          <Fact label={tr('usablePictures')} value={String(imagery?.usable_image_count ?? analysis.measured.clear_observation_count ?? 0)} />
          <Fact label={tr('howSure')} value={confidence?.label ? confidence.label.toUpperCase() : '—'} />
        </div>
        <p className="feature-note">{analysis.new_imagery?.note || imagery?.note}</p>
        {observationDates.length > 0 && (
          <div className="date-chips" aria-label={tr('pictureDates')}>
            {observationDates.slice(0, 10).map((item) => <span key={item}>{item}</span>)}
          </div>
        )}
        {imagery?.gaps && imagery.gaps.length > 0 && (
          <p className="feature-note">
            <strong>{tr('dataGaps')}:</strong> {imagery.gaps.map((gap) => gap.month).join(', ')}. {tr('dataGapsNote')}
          </p>
        )}
        {confidence?.basis && <p className="feature-note">{confidence.basis}</p>}
      </section>

      {comparison?.available && (
        <section className="feature-card">
          <div className="feature-head"><h3>{tr('beforeAfter')}</h3></div>
          <div className="thumbnail-row">
            {[
              { label: tr('beforeLabel'), date: comparison.before_date, url: comparison.before_thumbnail },
              { label: tr('afterLabel'), date: comparison.after_date, url: comparison.after_thumbnail },
            ].map((item) => (
              <figure key={item.label} className="thumbnail-wrap">
                {item.url ? <img src={item.url} alt={item.label} /> : <div className="thumbnail-empty">{tr('imageUnavailable')}</div>}
                <figcaption className="thumbnail-caption">{item.label} · {date(item.date)}</figcaption>
              </figure>
            ))}
          </div>
          <p className="feature-note">{comparison.note}</p>
        </section>
      )}

      <section className="feature-card">
        <div className="feature-head"><h3>{tr('landCover')}</h3><span className="chip">{sample ? tr('sampleChip') : tr('landCoverChip')}</span></div>
        {classes.length === 0 && <p className="empty-state">{landcover?.note || tr('landCoverUnavailable')}</p>}
        {classes.map((item) => (
          <div key={item.name} className="mini-row">
            <span>{translateClass(language, item.name)}</span>
            <span className="mini-bar"><span style={{ width: `${Math.max(0, Math.min(100, item.fraction * 100))}%` }} /></span>
            <strong>{num(item.fraction * 100, 0)}%</strong>
          </div>
        ))}
        {changes.length > 0 && (
          <>
            <h4 className="mini-title">{tr('pastYearChange')}</h4>
            {changes.map((item) => (
              <div key={item.class_name} className="mini-row">
                <span>{translateClass(language, item.class_name)}</span>
                <span className="mini-bar"><span className={item.delta < 0 ? 'is-loss' : 'is-gain'} style={{ width: `${Math.min(100, Math.abs(item.delta) * 600)}%` }} /></span>
                <strong>{formatLocalSigned(language, item.delta * 100, 1)}%</strong>
              </div>
            ))}
          </>
        )}
        <p className="feature-note">{landcover?.note || tr('landCoverSignalNote')}</p>
        {!sample && <p className="panel-footnote warning-text">{tr('signalOnly')}</p>}
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>{tr('climateAndGroundTitle')}</h3></div>
        <div className="feature-facts">
          <Fact label={tr('temperatureShort')} value={climate?.temperature_c != null ? `${num(climate.temperature_c, 1)} °C` : '—'} />
          <Fact label={tr('soilMoisture')} value={num(climate?.soil_moisture, 2)} />
          <Fact label={tr('elevation')} value={terrain?.elevation_m != null ? `${num(terrain.elevation_m, 0)} m` : '—'} />
          <Fact label={tr('slope')} value={terrain?.slope_deg != null ? `${num(terrain.slope_deg, 1)}°` : '—'} />
        </div>
        <p className="feature-note">{climate?.note || terrain?.note}</p>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>{tr('olderTreeLossFire')}</h3></div>
        <div className="feature-facts">
          <Fact label={tr('treeCover2000')} value={forest?.treecover_2000_fraction != null ? `${num(forest.treecover_2000_fraction * 100, 0)}%` : '—'} />
          <Fact label={tr('treeLossSince2000')} value={forest?.loss_area_ha != null ? `${num(forest.loss_area_ha, 2)} ${tr('areaUnitShort')}` : '—'} />
          <Fact label={tr('fireSignals')} value={fire?.count != null ? String(fire.count) : '—'} />
          <Fact label={tr('latestFireSignal')} value={date(fire?.latest_date)} />
        </div>
        <p className="feature-note">{forest?.note || fire?.note}</p>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>{tr('soilEstimateTitle')}</h3><span className="chip">{sample ? tr('sampleChip') : tr('soilEstimateChip')}</span></div>
        {soil?.available && soil.properties ? (
          <div className="feature-facts">
            {soil.properties.map((item) => <Fact key={item.name} label={item.name} value={`${num(item.value, 2)} ${item.unit}`} />)}
          </div>
        ) : (
          <p className="empty-state">{soil?.note || tr('soilEstimateUnavailable')}</p>
        )}
        <p className="feature-note">{soil?.note}</p>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>{tr('forecastTitle')}</h3><span className="chip">{sample ? tr('sampleChip') : tr('forecastChip')}</span></div>
        {forecast?.available && forecast.current ? (
          <>
            <div className="feature-facts">
              <Fact label={tr('temperatureShort')} value={forecast.current.temperature_c != null ? `${num(forecast.current.temperature_c, 1)} °C` : '—'} />
              <Fact label={tr('humidityShort')} value={forecast.current.humidity_pct != null ? `${num(forecast.current.humidity_pct, 0)}%` : '—'} />
              <Fact label={tr('wind')} value={forecast.current.wind_kmh != null ? `${num(forecast.current.wind_kmh, 0)} km/h` : '—'} />
              <Fact label={tr('uv')} value={num(forecast.current.uv_index, 1)} />
            </div>
            <p className="feature-note">{forecast.note}</p>
          </>
        ) : (
          <p className="empty-state">{forecast?.note || tr('forecastUnavailable')}</p>
        )}
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>{tr('changeSignals')}</h3></div>
        <div className="feature-facts">
          <Fact label={tr('signalsInPeriod')} value={alerts?.count != null ? String(alerts.count) : '0'} />
          <Fact label={tr('sourceLabel')} value={alerts?.source || tr('notConnected')} />
        </div>
        <p className="feature-note">{alerts?.note}</p>
        <p className="feature-note warning-text">{tr('alertsFootnote')}</p>
      </section>
    </div>
  );
}
