import { useState } from 'react';
import type { Analysis } from '../types';
import { formatLocalNumber } from '../lib/i18n';
import { useLanguage } from '../lib/language';
import { monthName } from '../lib/format';

type IndexName = 'ndvi' | 'evi';

export default function BiomassTrend({ analysis }: { analysis: Analysis | null }) {
  const { language, t: tr } = useLanguage();
  const [metric, setMetric] = useState<IndexName>('ndvi');
  const rows = (analysis?.measured.records || []).filter((row) => row.is_current).slice(-12);
  const values = rows.map((row) => (metric === 'ndvi' ? row.ndvi : row.evi));
  const hasValues = values.some((value) => value !== null);

  return (
    <section className="glass-panel biomass-panel" aria-labelledby="biomass-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">{tr('greenness')}</span>
          <h2 id="biomass-title">{tr('cropGreennessTrend')}</h2>
        </div>
        <div className="segmented" aria-label={tr('greenness')}>
          <button
            type="button"
            className={metric === 'ndvi' ? 'is-active' : ''}
            onClick={() => setMetric('ndvi')}
          >
            {tr('ndviButton')}
          </button>
          <button
            type="button"
            className={metric === 'evi' ? 'is-active' : ''}
            onClick={() => setMetric('evi')}
          >
            {tr('eviButton')}
          </button>
        </div>
      </div>

      {!hasValues ? (
        <p className="empty-state">
          {analysis ? tr('trendNoClear') : tr('trendNotChecked')}
        </p>
      ) : (
        <>
          <div className="bar-chart" role="img" aria-label={`${tr('cropGreennessTrend')} · ${tr('clearPictures')}`}>
            {rows.map((row) => {
              const value = metric === 'ndvi' ? row.ndvi : row.evi;
              const height = value === null ? 0 : Math.max(2, Math.min(100, ((value + 0.2) / 1) * 100));
              return (
                <div className="bar-column" key={row.label}>
                  <div
                    className="spectral-bar"
                    style={{ height: `${height}%` }}
                    title={`${row.label}: ${formatLocalNumber(language, value ?? 0, 3)}`}
                  />
                  <span className="bar-label">{monthName(row.month)}</span>
                  <span className="bar-dot">{row.observations}</span>
                </div>
              );
            })}
          </div>
          <div className="chart-caption">
            <span>{metric === 'ndvi' ? tr('greennessNdvi') : tr('greennessEvi')} · {rows.length} · {tr('observations')}: {tr('clearPictures')}</span>
            <span>{analysis?.range.effective.start} → {analysis?.range.effective.end}</span>
          </div>
          <table className="visually-hidden">
            <caption>{tr('cropGreennessTrend')}</caption>
            <thead><tr><th>{tr('month')}</th><th>{tr('greenness')}</th><th>{tr('observations')}</th></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td>{formatLocalNumber(language, (metric === 'ndvi' ? row.ndvi : row.evi) ?? 0, 3)}</td>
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
