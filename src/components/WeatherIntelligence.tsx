import type { Analysis } from '../types';
import { formatNumber } from '../lib/format';
import { SunIcon } from './Icons';

export default function WeatherIntelligence({ analysis }: { analysis: Analysis | null }) {
  const currentRain = (analysis?.measured.records || []).filter(
    (row) => row.is_current && row.rainfall_mm !== null,
  );
  const rainfall = currentRain[currentRain.length - 1];
  return (
    <section className="glass-panel weather-panel" aria-labelledby="weather-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Weather intelligence</span>
          <h2 id="weather-title">Conditions</h2>
        </div>
        <SunIcon className="weather-icon" width={34} height={34} />
      </div>
      <div className="weather-empty">
        <span className="weather-value">—</span>
        <span>No live weather feed connected</span>
        <small>Temperature, wind, humidity and UV are not retrieved by this prototype.</small>
      </div>
      <div className="weather-grid">
        <div className="weather-metric"><span>Temperature</span><strong>—</strong></div>
        <div className="weather-metric"><span>Wind</span><strong>—</strong></div>
        <div className="weather-metric"><span>Humidity</span><strong>—</strong></div>
        <div className="weather-metric"><span>UV</span><strong>—</strong></div>
      </div>
      <div className="weather-rain">
        <span>CHIRPS rainfall context</span>
        <strong>{rainfall ? `${formatNumber(rainfall.rainfall_mm, 1)} mm (${rainfall.label})` : '—'}</strong>
        <small>About 5.6 km resolution · regional context only</small>
      </div>
    </section>
  );
}
