import type { ReactNode } from 'react';
import type { Analysis } from '../types';
import { formatLocalDate, formatLocalNumber, formatLocalSigned } from '../lib/i18n';
import { signalClass } from '../lib/format';
import { useLanguage } from '../lib/language';

interface Props {
  analysis: Analysis | null;
  onExportCsv: () => void;
  onExportReport: () => void;
  onAnalyze: () => void;
}

export default function ResultPanel({ analysis, onExportCsv, onExportReport, onAnalyze }: Props) {
  const { language, t: tr } = useLanguage();

  function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
      <section className="result-section">
        <h3>{title}</h3>
        {children}
      </section>
    );
  }

  if (!analysis) {
    return (
      <div className="empty-state">
        <p>{tr('statusNotChecked')}.</p>
        <button type="button" className="primary-button" onClick={onAnalyze}>
          {tr('checkArea')}
        </button>
      </div>
    );
  }

  const date = (value: string | null | undefined) => formatLocalDate(value, language);
  const number = (value: number | null | undefined, digits = 2) => formatLocalNumber(language, value ?? 0, digits);
  const current = analysis.measured.records.filter((row) => row.is_current);

  return (
    <div className="result-panel">
      {analysis.sample && (
        <div className="sample-note" role="status">
          <strong>{tr('sampleWarning')}</strong>
          <span>{analysis.sample_notice || tr('sampleBannerDetail')}</span>
        </div>
      )}
      <div className={`signal-banner ${signalClass(analysis.experimental.level)}`}>
        <span className="eyebrow">{tr('signalToCheck')}</span>
        <strong>{analysis.experimental.label}</strong>
        <p>{analysis.experimental.validation}</p>
      </div>

      <Section title={tr('clearPictureDetails')}>
        <dl className="evidence-list">
          <div><dt>{tr('clearPicturesUsed')}</dt><dd>{number(analysis.measured.clear_observation_count, 0)}</dd></div>
          <div><dt>{tr('latestClearPicture')}</dt><dd>{date(analysis.measured.latest_observation?.date)}</dd></div>
          <div>
            <dt>{tr('cloudCoverLatest')}</dt>
            <dd>{number(analysis.measured.latest_observation?.cloudy_pixel_percentage, 1)}%</dd>
          </div>
          <div><dt>{tr('mapDetailLevel')}</dt><dd>{number(analysis.area.sampling_scale_m, 0)} m</dd></div>
          <div><dt>{tr('rainfallArea')}</dt><dd>{analysis.measured.rainfall_band}</dd></div>
        </dl>
      </Section>

      <Section title={tr('monthByMonth')}>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>{tr('month')}</th><th>{tr('greennessNdvi')}</th><th>{tr('greennessEvi')}</th><th>{tr('observations')}</th><th>{tr('rainMm')}</th></tr>
            </thead>
            <tbody>
              {current.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}{row.partial_month ? ' *' : ''}</td>
                  <td>{formatLocalNumber(language, row.ndvi, 3)}</td>
                  <td>{formatLocalNumber(language, row.evi, 3)}</td>
                  <td>{row.observations}</td>
                  <td>{formatLocalNumber(language, row.rainfall_mm, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {current.some((row) => row.partial_month) && (
          <p className="panel-footnote">{tr('partialMonthNote')}</p>
        )}
      </Section>

      <Section title={tr('experimentalSignalTitle')}>
        <p className="model-note">{analysis.experimental.note}</p>
        <dl className="evidence-list">
          {analysis.experimental.evidence.map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd>{formatLocalSigned(language, item.value, 3)} <small>{item.unit}</small></dd>
            </div>
          ))}
        </dl>
        <p className="panel-footnote">{analysis.experimental.explanation}</p>
        <p className="panel-footnote warning-text">{tr('signalOnly')}</p>
      </Section>

      <Section title={tr('whyThisSignal')}>
        <p>{analysis.explanation}</p>
        <p className="review-note"><strong>{tr('fieldCheckRequired')}</strong> {analysis.human_review_note}</p>
      </Section>

      <Section title={tr('pictureQuality')}>
        <p>{analysis.measured.data_quality.mask}</p>
        <p>{tr('clearPicturesUsed')}: {analysis.measured.data_quality.min_valid_fraction}.</p>
        <p>{analysis.measured.data_quality.anomaly_baseline_note}</p>
        {Object.entries(analysis.measured.data_quality.layer_errors).map(([name, message]) => (
          <p key={name} className="warning-text">{message}</p>
        ))}
        {analysis.range.notes.map((note) => <p key={note} className="panel-footnote">{note}</p>)}
      </Section>

      <div className="export-row">
        <button type="button" className="primary-button" onClick={onExportCsv}>{tr('downloadTable')}</button>
        <button type="button" className="secondary-button" onClick={onExportReport}>{tr('downloadShortReport')}</button>
      </div>
      <p className="panel-footnote">{tr('madeOn')} {analysis.generated_at || tr('dateUnavailable')} · {tr('datesLabel')} {analysis.range.effective.start} – {analysis.range.effective.end}</p>
    </div>
  );
}
