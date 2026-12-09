import type { Analysis } from '../types';
import { formatDate, formatNumber, formatSigned } from '../lib/format';

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="feature-fact">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export default function MonitoringDetails({ analysis }: { analysis: Analysis }) {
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

  return (
    <div className="feature-stack">
      {sample && (
        <div className="sample-note" role="status">
          <strong>Sample data</strong>
          <span>{analysis.sample_notice || 'Earth Engine is not configured, so these values are clearly labelled sample data.'}</span>
        </div>
      )}

      <section className="feature-card">
        <div className="feature-head">
          <h3>Available imagery</h3>
          <span className="chip">{sample ? 'SAMPLE' : 'LIVE'}</span>
        </div>
        <div className="feature-facts">
          <Fact label="Latest clear image" value={formatDate(imagery?.latest_date)} />
          <Fact label="Cloud in scene" value={imagery?.cloud_percentage != null ? `${formatNumber(imagery.cloud_percentage, 0)}%` : '—'} />
          <Fact label="Usable images" value={String(imagery?.usable_image_count ?? analysis.measured.clear_observation_count ?? 0)} />
          <Fact label="Imagery confidence" value={confidence?.label ? confidence.label.toUpperCase() : '—'} />
        </div>
        <p className="feature-note">{analysis.new_imagery?.note || imagery?.note}</p>
        {observationDates.length > 0 && (
          <div className="date-chips" aria-label="Observation dates">
            {observationDates.slice(0, 10).map((date) => <span key={date}>{date}</span>)}
          </div>
        )}
        {imagery?.gaps && imagery.gaps.length > 0 && (
          <p className="feature-note">
            <strong>Data gaps:</strong> {imagery.gaps.map((gap) => gap.month).join(', ')}. Clouds and revisit timing can leave months without a clear image.
          </p>
        )}
        {confidence?.basis && <p className="feature-note">{confidence.basis}</p>}
      </section>

      {comparison?.available && (
        <section className="feature-card">
          <div className="feature-head"><h3>Before / after imagery</h3></div>
          <div className="thumbnail-row">
            {[
              { label: 'Before', date: comparison.before_date, url: comparison.before_thumbnail },
              { label: 'After', date: comparison.after_date, url: comparison.after_thumbnail },
            ].map((item) => (
              <figure key={item.label} className="thumbnail-wrap">
                {item.url ? <img src={item.url} alt={`${item.label} parcel imagery`} /> : <div className="thumbnail-empty">Image unavailable</div>}
                <figcaption className="thumbnail-caption">{item.label} · {formatDate(item.date)}</figcaption>
              </figure>
            ))}
          </div>
          <p className="feature-note">{comparison.note}</p>
        </section>
      )}

      <section className="feature-card">
        <div className="feature-head"><h3>Land cover</h3><span className="chip">{sample ? 'SAMPLE' : 'DYNAMIC WORLD'}</span></div>
        {classes.length === 0 && <p className="empty-state">{landcover?.note || 'Land-cover composition is not available.'}</p>}
        {classes.map((item) => (
          <div key={item.name} className="mini-row">
            <span>{item.name}</span>
            <span className="mini-bar"><span style={{ width: `${Math.max(0, Math.min(100, item.fraction * 100))}%` }} /></span>
            <strong>{formatNumber(item.fraction * 100, 0)}%</strong>
          </div>
        ))}
        {changes.length > 0 && (
          <>
            <h4 className="mini-title">Change since the previous year</h4>
            {changes.map((item) => (
              <div key={item.class_name} className="mini-row">
                <span>{item.class_name}</span>
                <span className="mini-bar"><span className={item.delta < 0 ? 'is-loss' : 'is-gain'} style={{ width: `${Math.min(100, Math.abs(item.delta) * 600)}%` }} /></span>
                <strong>{formatSigned(item.delta * 100, 1)}%</strong>
              </div>
            ))}
          </>
        )}
        <p className="feature-note">{landcover?.note || 'Land-cover changes are signals for investigation, not proof of illegal activity.'}</p>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>Climate and terrain</h3></div>
        <div className="feature-facts">
          <Fact label="ERA5 temperature" value={climate?.temperature_c != null ? `${formatNumber(climate.temperature_c, 1)} °C` : '—'} />
          <Fact label="Modelled soil moisture" value={climate?.soil_moisture != null ? formatNumber(climate.soil_moisture, 2) : '—'} />
          <Fact label="Elevation" value={terrain?.elevation_m != null ? `${formatNumber(terrain.elevation_m, 0)} m` : '—'} />
          <Fact label="Mean slope" value={terrain?.slope_deg != null ? `${formatNumber(terrain.slope_deg, 1)}°` : '—'} />
        </div>
        <p className="feature-note">{climate?.note || terrain?.note}</p>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>Historical forest and fire</h3></div>
        <div className="feature-facts">
          <Fact label="Tree cover in 2000" value={forest?.treecover_2000_fraction != null ? `${formatNumber(forest.treecover_2000_fraction * 100, 0)}%` : '—'} />
          <Fact label="Hansen loss" value={forest?.loss_area_ha != null ? `${formatNumber(forest.loss_area_ha, 2)} ha` : '—'} />
          <Fact label="VIIRS detections" value={fire?.count != null ? String(fire.count) : '—'} />
          <Fact label="Latest detection" value={formatDate(fire?.latest_date)} />
        </div>
        <p className="feature-note">{forest?.note || fire?.note}</p>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>Soil</h3><span className="chip">{sample ? 'SAMPLE' : 'SOILGRIDS'}</span></div>
        {soil?.available && soil.properties ? (
          <div className="feature-facts">
            {soil.properties.map((item) => <Fact key={item.name} label={item.name} value={`${formatNumber(item.value, 2)} ${item.unit}`} />)}
          </div>
        ) : (
          <p className="empty-state">{soil?.note || 'Modelled soil values are not available.'}</p>
        )}
        <p className="feature-note">{soil?.note}</p>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>Forecast</h3><span className="chip">{sample ? 'SAMPLE' : 'OPEN-METEO'}</span></div>
        {forecast?.available && forecast.current ? (
          <>
            <div className="feature-facts">
              <Fact label="Temperature" value={forecast.current.temperature_c != null ? `${formatNumber(forecast.current.temperature_c, 1)} °C` : '—'} />
              <Fact label="Humidity" value={forecast.current.humidity_pct != null ? `${formatNumber(forecast.current.humidity_pct, 0)}%` : '—'} />
              <Fact label="Wind" value={forecast.current.wind_kmh != null ? `${formatNumber(forecast.current.wind_kmh, 0)} km/h` : '—'} />
              <Fact label="UV index" value={formatNumber(forecast.current.uv_index, 1)} />
            </div>
            <p className="feature-note">{forecast.note}</p>
          </>
        ) : (
          <p className="empty-state">{forecast?.note || 'No forecast is available.'}</p>
        )}
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>Disturbance alerts</h3></div>
        <div className="feature-facts">
          <Fact label="Alerts in period" value={alerts?.count != null ? String(alerts.count) : '0'} />
          <Fact label="Source" value={alerts?.source || 'Not configured'} />
        </div>
        <p className="feature-note">{alerts?.note}</p>
        <p className="feature-note warning-text">Alerts are signals for investigation, not proof of illegal activity.</p>
      </section>
    </div>
  );
}
