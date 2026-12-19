import { useState } from 'react';
import type { Analysis } from '../types';
import { formatNumber, monthName } from '../lib/format';

type IndexName = 'ndvi' | 'evi';

export default function BiomassTrend({ analysis }: { analysis: Analysis | null }) {
  const [metric, setMetric] = useState<IndexName>('ndvi');
  const rows = (analysis?.measured.records || []).filter((row) => row.is_current).slice(-12);
  const values = rows.map((row) => (metric === 'ndvi' ? row.ndvi : row.evi));
  const hasValues = values.some((value) => value !== null);

  return (
    <section className="glass-panel biomass-panel" aria-labelledby="biomass-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Spectral trend</span>
          <h2 id="biomass-title">Biomass Spectral Trend</h2>
        </div>
        <div className="segmented" aria-label="Vegetation index">
          <button
            type="button"
            className={metric === 'ndvi' ? 'is-active' : ''}
            onClick={() => setMetric('ndvi')}
          >
            NDVI
          </button>
          <button
            type="button"
            className={metric === 'evi' ? 'is-active' : ''}
            onClick={() => setMetric('evi')}
          >
            EVI
          </button>
        </div>
      </div>

      {!hasValues ? (
        <p className="empty-state">
          {analysis
            ? 'No clear observations in this period. Try a longer or less cloudy date range.'
            : 'Not analyzed yet. Press “Filter & analyze” to see the trend.'}
        </p>
      ) : (
        <>
          <div className="bar-chart" role="img" aria-label={`${metric.toUpperCase()} monthly values from real Sentinel-2 observations`}>
            {rows.map((row) => {
              const value = metric === 'ndvi' ? row.ndvi : row.evi;
              const height = value === null ? 0 : Math.max(2, Math.min(100, ((value + 0.2) / 1) * 100));
              return (
                <div className="bar-column" key={row.label}>
                  <div
                    className="spectral-bar"
                    style={{ height: `${height}%` }}
                    title={`${row.label}: ${formatNumber(value, 3)}`}
                  />
                  <span className="bar-label">{monthName(row.month)}</span>
                  <span className="bar-dot">{row.observations}</span>
                </div>
              );
            })}
          </div>
          <div className="chart-caption">
            <span>{metric.toUpperCase()} · {rows.length} monthly points · labels show clear observations</span>
            <span>
              Sentinel-2 L2A · {analysis?.range.effective.start} → {analysis?.range.effective.end}
            </span>
          </div>
          <table className="visually-hidden">
            <caption>Monthly {metric.toUpperCase()} values</caption>
            <thead><tr><th>Month</th><th>Value</th><th>Observations</th></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td>{formatNumber(metric === 'ndvi' ? row.ndvi : row.evi, 3)}</td>
                  <td>{row.observations}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
