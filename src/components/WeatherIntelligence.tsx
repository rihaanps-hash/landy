import type { Analysis } from '../types';
import { formatNumber } from '../lib/format';
import { SunIcon } from './Icons';

function weekday(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value.slice(5);
  return date.toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });
}

export default function WeatherIntelligence({ analysis }: { analysis: Analysis | null }) {
  const currentRain = (analysis?.measured.records || []).filter(
    (row) => row.is_current && row.rainfall_mm !== null,
  );
  const rainfall = currentRain[currentRain.length - 1];

  const forecast = analysis?.forecast;
  const weather = forecast?.available && forecast.current ? forecast.current : null;
  const daily = weather ? (forecast?.daily || []).slice(0, 5) : [];

  return (
    <section className="glass-panel weather-panel" aria-labelledby="weather-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Weather intelligence</span>
          <h2 id="weather-title">Conditions</h2>
        </div>
        <SunIcon className="weather-icon" width={34} height={34} />
      </div>
      {!weather ? (
        <p className="empty-state">
          {!analysis
            ? 'Not loaded yet. Press “Filter & analyze” to get the forecast for this area.'
            : forecast?.note || 'The forecast could not be loaded for this area.'}
        </p>
      ) : (
        <>
          <div className="weather-empty">
            <span className="weather-value">
              {weather.temperature_c == null ? '—' : `${formatNumber(weather.temperature_c, 1)}°C`}
            </span>
            <span>{forecast?.sample ? 'Sample forecast' : forecast?.source || 'Open-Meteo forecast'}</span>
            <small>{forecast?.note || 'Short-term forecast, not a field measurement.'}</small>
          </div>
          <div className="weather-grid">
            <div className="weather-metric">
              <span>Temperature</span>
              <strong>{weather.temperature_c == null ? '—' : `${formatNumber(weather.temperature_c, 1)}°C`}</strong>
            </div>
            <div className="weather-metric">
              <span>Wind</span>
              <strong>{weather.wind_kmh == null ? '—' : `${formatNumber(weather.wind_kmh, 1)} km/h`}</strong>
            </div>
            <div className="weather-metric">
              <span>Humidity</span>
              <strong>{weather.humidity_pct == null ? '—' : `${formatNumber(weather.humidity_pct, 0)}%`}</strong>
            </div>
            <div className="weather-metric">
              <span>UV</span>
              <strong>{weather.uv_index == null ? '—' : formatNumber(weather.uv_index, 1)}</strong>
            </div>
          </div>
          {daily.length > 0 && (
            <>
              <span className="weather-days-label">Next 5 days{forecast?.sample ? ' · sample' : ''}</span>
              <div className="weather-days">
                {daily.map((day) => (
                  <div className="weather-day" key={day.date}>
                    <span>{weekday(day.date)}</span>
                    <strong>{formatNumber(day.tmax, 0)}° / {formatNumber(day.tmin, 0)}°</strong>
                    <small>{formatNumber(day.rain_mm, 1)} mm</small>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {rainfall && (
        <div className="weather-rain">
          <span>CHIRPS rainfall context</span>
          <strong>{`${formatNumber(rainfall.rainfall_mm, 1)} mm (${rainfall.label})`}</strong>
          <small>
            {analysis?.sample ? 'Sample rainfall context · about' : 'About'} 5.6 km resolution · regional context only
          </small>
        </div>
      )}
    </section>
  );
}
