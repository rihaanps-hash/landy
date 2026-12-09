import type { ReactNode } from 'react';
import type { Analysis } from '../types';
import { formatDate, formatNumber, formatSigned, signalClass } from '../lib/format';

interface Props {
  analysis: Analysis | null;
  onExportCsv: () => void;
  onExportReport: () => void;
  onAnalyze: () => void;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="result-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export default function ResultPanel({ analysis, onExportCsv, onExportReport, onAnalyze }: Props) {
  if (!analysis) {
    return (
      <div className="empty-state">
        <p>No analysis has been run for this area yet.</p>
        <button type="button" className="primary-button" onClick={onAnalyze}>
          Run analysis
        </button>
      </div>
    );
  }

  const current = analysis.measured.records.filter((row) => row.is_current);
  return (
    <div className="result-panel">
      {analysis.sample && (
        <div className="sample-note" role="status">
          <strong>Sample data</strong>
          <span>{analysis.sample_notice || 'Earth Engine is not configured, so this result is clearly labelled sample data.'}</span>
        </div>
      )}
      <div className={`signal-banner ${signalClass(analysis.experimental.level)}`}>
        <span className="eyebrow">Experimental signal</span>
        <strong>{analysis.experimental.label}</strong>
        <p>{analysis.experimental.validation}</p>
      </div>

      <Section title="Measured evidence">
        <dl className="evidence-list">
          <div><dt>Clear Sentinel-2 observations</dt><dd>{analysis.measured.clear_observation_count}</dd></div>
          <div><dt>Latest usable image</dt><dd>{formatDate(analysis.measured.latest_observation?.date)}</dd></div>
          <div>
            <dt>Latest scene cloudiness</dt>
            <dd>{formatNumber(analysis.measured.latest_observation?.cloudy_pixel_percentage, 1)}%</dd>
          </div>
          <div><dt>Sampling scale</dt><dd>{analysis.area.sampling_scale_m} m</dd></div>
          <div><dt>CHIRPS band</dt><dd>{analysis.measured.rainfall_band}</dd></div>
        </dl>
      </Section>

      <Section title="Current-period monthly values">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>Month</th><th>NDVI</th><th>EVI</th><th>Obs.</th><th>Rain (mm)</th></tr>
            </thead>
            <tbody>
              {current.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}{row.partial_month ? ' *' : ''}</td>
                  <td>{formatNumber(row.ndvi, 3)}</td>
                  <td>{formatNumber(row.evi, 3)}</td>
                  <td>{row.observations}</td>
                  <td>{formatNumber(row.rainfall_mm, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {current.some((row) => row.partial_month) && (
          <p className="panel-footnote">* Month is incomplete for the selected end date.</p>
        )}
      </Section>

      <Section title="Unvalidated model output">
        <p className="model-note">{analysis.experimental.note}</p>
        <dl className="evidence-list">
          {analysis.experimental.evidence.map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd>{formatSigned(item.value, 3)} <small>{item.unit}</small></dd>
            </div>
          ))}
        </dl>
        <p className="panel-footnote">{analysis.experimental.explanation}</p>
      </Section>

      <Section title="Why this signal appeared">
        <p>{analysis.explanation}</p>
        <p className="review-note"><strong>Field check required.</strong> {analysis.human_review_note}</p>
      </Section>

      <Section title="Data quality">
        <p>{analysis.measured.data_quality.mask}</p>
        <p>Minimum usable-pixel fraction per image: {analysis.measured.data_quality.min_valid_fraction}.</p>
        <p>{analysis.measured.data_quality.anomaly_baseline_note}</p>
        {Object.entries(analysis.measured.data_quality.layer_errors).map(([name, message]) => (
          <p key={name} className="warning-text">{message}</p>
        ))}
        {analysis.range.notes.map((note) => <p key={note} className="panel-footnote">{note}</p>)}
      </Section>

      <div className="export-row">
        <button type="button" className="primary-button" onClick={onExportCsv}>Download data table (CSV)</button>
        <button type="button" className="secondary-button" onClick={onExportReport}>Download short report</button>
      </div>
      <p className="panel-footnote">Generated {analysis.generated_at || 'not recorded'} · Period {analysis.range.effective.start} to {analysis.range.effective.end}</p>
    </div>
  );
}
