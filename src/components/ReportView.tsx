import { useEffect, useState } from 'react';

import { apiPost, apiUrl } from '../api/client';
import type { ReportPayload, ReportSummary } from '../types';
import { formatNumber } from '../lib/format';
import { formatLocalDate, formatLocalSigned, translateClass } from '../lib/i18n';
import { useLanguage } from '../lib/language';
import { CloseIcon } from './Icons';
import PolygonSketch from './PolygonSketch';

interface Props {
  token: string;
  onClose: () => void;
}

function ReportImage({
  url,
  label,
  date,
  fallback,
}: {
  url: string | null | undefined;
  label: string;
  date: string | null;
  fallback: string;
}) {
  const { language } = useLanguage();
  const [failed, setFailed] = useState(false);
  return (
    <figure className="thumbnail-wrap report-image">
      {url && !failed ? (
        <img src={url} alt={label} onError={() => setFailed(true)} />
      ) : (
        <div className="thumbnail-empty">{fallback}</div>
      )}
      <figcaption className="thumbnail-caption">{label} · {formatLocalDate(date, language)}</figcaption>
    </figure>
  );
}

export default function ReportView({ token, onClose }: Props) {
  const { language, t: tr } = useLanguage();
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiPost<ReportSummary>('/api/reports/resolve', { token })
      .then((record) => {
        if (active) setReport(record.payload);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : tr('reportUnavailable'));
      });
    return () => {
      active = false;
    };
  }, [token, tr]);

  const date = (value: string | null | undefined) => formatLocalDate(value, language);

  if (error) {
    return (
      <div className="report-page">
        <div className="report-paper glass-panel">
          <div className="report-top">
            <div><span className="eyebrow">{tr('sharedReport')}</span><h1>{tr('reportUnavailable')}</h1></div>
            <button type="button" className="icon-button" aria-label={tr('close')} onClick={onClose}><CloseIcon /></button>
          </div>
          <p className="empty-state">{error}</p>
          <p className="feature-note">{tr('reportFooterNote')}</p>
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="report-page">
        <div className="report-paper glass-panel"><p className="empty-state">{tr('loadingReport')}</p></div>
      </div>
    );
  }

  const confidence = report.observation.confidence;
  const confidenceLabel = 'label' in confidence ? confidence.label.toUpperCase() : '—';
  const confidenceBasis = 'basis' in confidence ? String(confidence.basis) : '';
  const changes = report.land_cover.change || [];

  return (
    <div className="report-page">
      <div className="report-paper">
        <header className="report-top">
          <div>
            <span className="eyebrow">{tr('sharedReport')}</span>
            <h1>{report.title}</h1>
            <p className="report-subtitle">
              {tr('madeOn')} {date(report.created_at)} · {report.parcel.name} · {formatNumber(report.parcel.area_ha, 1)} {tr('areaUnitShort')}
              {report.sample ? ` · ${tr('sampleChip')}` : ''}
            </p>
          </div>
          <div className="report-actions">
            <button type="button" className="ghost-button" onClick={() => window.print()}>{tr('printSavePdf')}</button>
            <button type="button" className="icon-button" aria-label={tr('close')} onClick={onClose}><CloseIcon /></button>
          </div>
        </header>

        {report.sample && (
          <div className="sample-note" role="status">
            <strong>{tr('sampleReport')}</strong>
            <span>{tr('sampleReportDetail')}</span>
          </div>
        )}

        <div className="report-grid">
          <section className="report-block">
            <h2>{tr('parcelAndPicture')}</h2>
            <PolygonSketch geometry={report.parcel.geometry} />
            <dl className="evidence-list">
              <div><dt>{tr('fieldName')}</dt><dd>{report.parcel.name}</dd></div>
              <div><dt>{tr('approximateArea')}</dt><dd>{formatNumber(report.parcel.area_ha, 2)} {tr('areaUnitShort')}</dd></div>
              <div><dt>{tr('centre')}</dt><dd>{report.parcel.centroid.lat != null ? `${formatNumber(report.parcel.centroid.lat, 5)}, ${formatNumber(report.parcel.centroid.lon, 5)}` : '—'}</dd></div>
              <div><dt>{tr('latestClearPicture')}</dt><dd>{date(report.observation.latest_image_date)}</dd></div>
              <div><dt>{tr('observationPeriod')}</dt><dd>{report.observation.period ? `${report.observation.period.start} → ${report.observation.period.end}` : '—'}</dd></div>
              <div><dt>{tr('howSure')}</dt><dd>{confidenceLabel}</dd></div>
              <div><dt>{tr('affectedAreaEstimate')}</dt><dd>{formatNumber(report.estimated_affected_area_ha, 2)} {tr('areaUnitShort')}</dd></div>
            </dl>
            {confidenceBasis && <p className="feature-note">{confidenceBasis}</p>}
            {report.observation.gaps.length > 0 && (
              <p className="feature-note"><strong>{tr('dataGaps')}:</strong> {report.observation.gaps.map((gap) => gap.month).join(', ')}</p>
            )}
            {report.observation.cloud_percentage != null && (
              <p className="feature-note">{tr('cloudsInLatest')}: {formatNumber(report.observation.cloud_percentage, 0)}%.</p>
            )}
            {report.parcel.notes && <p className="feature-note"><strong>{tr('parcelNoteLabel')}:</strong> {report.parcel.notes}</p>}
          </section>

          <section className="report-block">
            <h2>{tr('beforeAfter')}</h2>
            {report.before_after.available ? (
              <div className="thumbnail-row">
                <ReportImage url={report.before_after.before_thumbnail} label={tr('beforeLabel')} date={report.before_after.before_date} fallback={tr('reportImageUnavailable')} />
                <ReportImage url={report.before_after.after_thumbnail} label={tr('afterLabel')} date={report.before_after.after_date} fallback={tr('reportImageUnavailable')} />
              </div>
            ) : (
              <p className="empty-state">{report.before_after.note || tr('beforeAfterUnavailable')}</p>
            )}
            <p className="feature-note">{report.before_after.note}</p>
            <h3 className="mini-title">{tr('pictureDates')}</h3>
            <div className="date-chips">
              {report.observation.observation_dates.slice(0, 12).map((item) => <span key={item}>{item}</span>)}
              {report.observation.observation_dates.length === 0 && <span>{tr('noClearDates')}</span>}
            </div>
          </section>
        </div>

        <section className="report-block">
          <h2>{tr('landCoverChangeTitle')}</h2>
          {changes.length === 0 && <p className="empty-state">{report.land_cover.note || tr('landCoverNoChange')}</p>}
          {changes.length > 0 && (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>{tr('tableClass')}</th><th>{tr('tableBefore')}</th><th>{tr('tableAfter')}</th><th>{tr('tableChange')}</th><th>{tr('tableAreaChange')}</th></tr></thead>
                <tbody>
                  {changes.map((item) => (
                    <tr key={item.class_name}>
                      <td>{translateClass(language, item.class_name)}</td>
                      <td>{formatNumber(item.from_fraction * 100, 1)}%</td>
                      <td>{formatNumber(item.to_fraction * 100, 1)}%</td>
                      <td>{formatLocalSigned(language, item.delta * 100, 1)}%</td>
                      <td>{formatLocalSigned(language, item.area_ha, 2)} {tr('areaUnitShort')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="feature-note">{report.land_cover.note}</p>
        </section>

        <section className="report-block">
          <h2>{tr('changeSignals')}</h2>
          <dl className="evidence-list">
            <div><dt>{tr('alertsCount')}</dt><dd>{report.alerts.count ?? 0}</dd></div>
            <div><dt>{tr('sourceLabel')}</dt><dd>{report.alerts.source || tr('notConnected')}</dd></div>
          </dl>
          {report.alerts.items && report.alerts.items.length > 0 && (
            <ul className="plain-list">
              {report.alerts.items.map((item) => (
                <li key={`${item.date}-${item.type}`}>{item.date} · {item.type} · {formatNumber(item.area_ha, 2)} {tr('areaUnitShort')} · {item.confidence}</li>
              ))}
            </ul>
          )}
          <p className="feature-note">{report.alerts.note}</p>
        </section>

        <section className="report-block">
          <h2>{tr('fieldNotesAndPhotos')}</h2>
          {report.field_notes.length === 0 && report.photos.length === 0 && <p className="empty-state">{tr('noFieldNotes')}</p>}
          <div className="timeline">
            {report.field_notes.map((entry) => (
              <div key={entry.id} className="timeline-item">
                <span className="timeline-dot" />
                <div>
                  <strong>{date(entry.entry_date)} · {entry.kind.replace(/_/g, ' ')}</strong>
                  <p>{entry.note}</p>
                </div>
              </div>
            ))}
          </div>
          {report.photos.length > 0 && (
            <div className="photo-grid">
              {report.photos.map((photo) => (
                <figure key={photo.id} className="photo-tile">
                  <img src={apiUrl(photo.url)} alt={photo.caption || tr('fieldPhoto')} />
                  <figcaption>
                    <strong>{date(photo.taken_date)}</strong>
                    <span>{photo.caption || photo.original_name || tr('fieldPhoto')}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>

        <section className="report-block">
          <h2>{tr('soilRecordsTitle')}</h2>
          {report.soil.length === 0 && <p className="empty-state">{tr('noSoilReportLabel')}</p>}
          {report.soil.map((entry) => (
            <div key={entry.id} className="compact-item">
              <div>
                <strong>{entry.source} · {date(entry.entry_date)}</strong>
                <span>{Object.entries(entry.values).map(([key, value]) => `${key}: ${String(value)}`).join(' · ') || '—'}</span>
                {entry.notes && <small>{entry.notes}</small>}
              </div>
            </div>
          ))}
        </section>

        <section className="report-block">
          <h2>{tr('restorationProgress')}</h2>
          {report.restoration.length === 0 && <p className="empty-state">{tr('noRestorationReportLabel')}</p>}
          {report.restoration.map((action) => (
            <div key={action.id} className="restoration-report">
              <h3 className="mini-title">{action.title} · {tr('started')} {date(action.start_date)} · {tr('target')} {action.target || '—'}</h3>
              {action.entries.length === 0 && <p className="feature-note">{tr('noUpdatesYet')}</p>}
              {action.entries.map((entry) => (
                <p key={entry.id} className="feature-note">{date(entry.entry_date)} · {entry.note}</p>
              ))}
            </div>
          ))}
        </section>

        <section className="report-block">
          <h2>{tr('dataSources')}</h2>
          <ul className="plain-list">
            {report.data_sources.map((source) => (
              <li key={source.name}>
                {source.url ? <a href={source.url} target="_blank" rel="noreferrer">{source.name}</a> : source.name}
                {source.collection && <code className="source-code"> {source.collection}</code>}
              </li>
            ))}
          </ul>
        </section>

        <footer className="report-footer">
          <p className="warning-text">{tr('reportDisclaimer')}</p>
          {report.disclaimer && report.disclaimer !== tr('reportDisclaimer') && <p>{report.disclaimer}</p>}
          <p>{tr('reportFooterNote')}</p>
        </footer>
      </div>
    </div>
  );
}
