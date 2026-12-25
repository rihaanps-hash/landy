import type { Analysis } from '../types';
import { formatLocalNumber } from '../lib/i18n';
import { useLanguage } from '../lib/language';
import { SunIcon } from './Icons';

export default function WeatherIntelligence({ analysis }: { analysis: Analysis | null }) {
  const { language, t: tr } = useLanguage();
  const currentRain = (analysis?.measured.records || []).filter(
    (row) => row.is_current && row.rainfall_mm !== null,
  );
  const rainfall = currentRain[currentRain.length - 1];

  const forecast = analysis?.forecast;
  const weather = forecast?.available && forecast.current ? forecast.current : null;
  const daily = weather ? (forecast?.daily || []).slice(0, 5) : [];
  const num = (value: number | null | undefined, digits = 1) =>
    value === null || value === undefined ? '—' : formatLocalNumber(language, value, digits);

  function weekday(value: string): string {
    const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return value.slice(5);
    return date.toLocaleDateString(language === 'hi' ? 'hi-IN' : language === 'te' ? 'te-IN' : 'en-IN', {
      weekday: 'short',
      timeZone: 'UTC',
    });
  }

  return (
    <section className="glass-panel weather-panel" aria-labelledby="weather-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">{tr('weatherConditions')}</span>
          <h2 id="weather-title">{tr('weatherConditions')}</h2>
        </div>
        <SunIcon className="weather-icon" width={34} height={34} />
      </div>
      {!weather ? (
        <p className="empty-state">
          {!analysis ? tr('weatherCheckPrompt') : forecast?.note || tr('weatherNotLoaded')}
        </p>
      ) : (
        <>
          <div className="weather-empty">
            <span className="weather-value">
              {weather.temperature_c == null ? '—' : `${num(weather.temperature_c, 1)}°C`}
            </span>
            <span>{forecast?.sample ? tr('forecastSampleLabel') : tr('forecastTitle')}</span>
            <small>{forecast?.note || tr('weatherFootnote')}</small>
          </div>
          <div className="weather-grid">
            <div className="weather-metric">
              <span>{tr('temperatureShort')}</span>
              <strong>{weather.temperature_c == null ? '—' : `${num(weather.temperature_c, 1)}°C`}</strong>
            </div>
            <div className="weather-metric">
              <span>{tr('wind')}</span>
              <strong>{weather.wind_kmh == null ? '—' : `${num(weather.wind_kmh, 1)} km/h`}</strong>
            </div>
            <div className="weather-metric">
              <span>{tr('humidityShort')}</span>
              <strong>{weather.humidity_pct == null ? '—' : `${num(weather.humidity_pct, 0)}%`}</strong>
            </div>
            <div className="weather-metric">
              <span>{tr('uv')}</span>
              <strong>{num(weather.uv_index, 1)}</strong>
            </div>
          </div>
          {daily.length > 0 && (
            <>
              <span className="weather-days-label">{tr('next5Days')}{forecast?.sample ? ` · ${tr('sampleChip')}` : ''}</span>
              <div className="weather-days">
                {daily.map((day) => (
                  <div className="weather-day" key={day.date}>
                    <span>{weekday(day.date)}</span>
                    <strong>{num(day.tmax, 0)}° / {num(day.tmin, 0)}°</strong>
                    <small>{num(day.rain_mm, 1)} mm</small>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {rainfall && (
        <div className="weather-rain">
          <span>{tr('rainfallContext')}</span>
          <strong>{`${num(rainfall.rainfall_mm, 1)} mm (${rainfall.label})`}</strong>
          <small>
            {analysis?.sample ? `${tr('sampleChip')} · ` : ''}{tr('weatherFootnote')}
          </small>
        </div>
      )}
    </section>
  );
}
