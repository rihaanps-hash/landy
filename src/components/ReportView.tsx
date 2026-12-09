import { useEffect, useState } from 'react';

import { apiPost, apiUrl } from '../api/client';
import type { ReportPayload, ReportSummary } from '../types';
import { formatDate, formatNumber, formatSigned } from '../lib/format';
import { CloseIcon } from './Icons';
import PolygonSketch from './PolygonSketch';

interface Props {
  token: string;
  onClose: () => void;
}

function ReportImage({ url, label, date }: { url: string | null | undefined; label: string; date: string | null }) {
  const [failed, setFailed] = useState(false);
  return (
    <figure className="thumbnail-wrap report-image">
      {url && !failed ? (
        <img src={url} alt={`${label} parcel imagery`} onError={() => setFailed(true)} />
      ) : (
        <div className="thumbnail-empty">Image link unavailable or expired</div>
      )}
      <figcaption className="thumbnail-caption">{label} · {formatDate(date)}</figcaption>
    </figure>
  );
}

export default function ReportView({ token, onClose }: Props) {
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiPost<ReportSummary>('/api/reports/resolve', { token })
      .then((record) => {
        if (active) setReport(record.payload);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'The report could not be loaded.');
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (error) {
    return (
      <div className="report-page">
        <div className="report-paper glass-panel">
          <div className="report-top">
            <div><span className="eyebrow">LANDY · shared report</span><h1>Report unavailable</h1></div>
            <button type="button" className="icon-button" aria-label="Close report" onClick={onClose}><CloseIcon /></button>
          </div>
          <p className="empty-state">{error}</p>
          <p className="feature-note">A shared report link carries a saved snapshot. Field photos stay on the backend that stored them and may be unavailable later.</p>
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="report-page">
        <div className="report-paper glass-panel"><p className="empty-state">Loading report…</p></div>
      </div>
    );
  }

  const confidence = report.observation.confidence;
  const confidenceLabel = 'label' in confidence ? String(confidence.label).toUpperCase() : '—';
  const confidenceBasis = 'basis' in confidence ? String(confidence.basis) : '';
  const changes = report.land_cover.change || [];

  return (
    <div className="report-page">
      <div className="report-paper">
        <header className="report-top">
          <div>
            <span className="eyebrow">LANDY · land-monitoring report</span>
            <h1>{report.title}</h1>
            <p className="report-subtitle">
              Created {formatDate(report.created_at)} · {report.parcel.name} · {formatNumber(report.parcel.area_ha, 1)} ha
              {report.sample ? ' · SAMPLE DATA' : ''}
            </p>
          </div>
          <div className="report-actions">
            <button type="button" className="ghost-button" onClick={() => window.print()}>Print / save PDF</button>
            <button type="button" className="icon-button" aria-label="Close report" onClick={onClose}><CloseIcon /></button>
          </div>
        </header>

        {report.sample && (
          <div className="sample-note" role="status">
            <strong>Sample data report</strong>
            <span>
              Earth Engine was not configured when this report was generated. Values are clearly labelled
              sample data and must not be used as evidence of an incident.
            </span>
          </div>
        )}

        <div className="report-grid">
          <section className="report-block">
            <h2>Parcel and observation</h2>
            <PolygonSketch geometry={report.parcel.geometry} />
            <dl className="evidence-list">
              <div><dt>Parcel</dt><dd>{report.parcel.name}</dd></div>
              <div><dt>Approximate area</dt><dd>{formatNumber(report.parcel.area_ha, 2)} ha</dd></div>
              <div><dt>Centre</dt><dd>{report.parcel.centroid.lat != null ? `${formatNumber(report.parcel.centroid.lat, 5)}, ${formatNumber(report.parcel.centroid.lon, 5)}` : '—'}</dd></div>
              <div><dt>Latest clear image</dt><dd>{formatDate(report.observation.latest_image_date)}</dd></div>
              <div><dt>Observation period</dt><dd>{report.observation.period ? `${report.observation.period.start} → ${report.observation.period.end}` : '—'}</dd></div>
              <div><dt>Imagery confidence</dt><dd>{confidenceLabel}</dd></div>
              <div><dt>Estimated affected area</dt><dd>{formatNumber(report.estimated_affected_area_ha, 2)} ha</dd></div>
            </dl>
            {confidenceBasis && <p className="feature-note">{confidenceBasis}</p>}
            {report.observation.gaps.length > 0 && (
              <p className="feature-note"><strong>Data gaps:</strong> {report.observation.gaps.map((gap) => gap.month).join(', ')}</p>
            )}
            {report.observation.cloud_percentage != null && (
              <p className="feature-note">Scene cloud cover in the latest image: {formatNumber(report.observation.cloud_percentage, 0)}%.</p>
            )}
            {report.parcel.notes && <p className="feature-note"><strong>Parcel note:</strong> {report.parcel.notes}</p>}
          </section>

          <section className="report-block">
            <h2>Before / after imagery</h2>
            {report.before_after.available ? (
              <div className="thumbnail-row">
                <ReportImage url={report.before_after.before_thumbnail} label="Before" date={report.before_after.before_date} />
                <ReportImage url={report.before_after.after_thumbnail} label="After" date={report.before_after.after_date} />
              </div>
            ) : (
              <p className="empty-state">{report.before_after.note || 'Before/after imagery is not available.'}</p>
            )}
            <p className="feature-note">{report.before_after.note}</p>
            <h3 className="mini-title">Observation dates</h3>
            <div className="date-chips">
              {report.observation.observation_dates.slice(0, 12).map((date) => <span key={date}>{date}</span>)}
              {report.observation.observation_dates.length === 0 && <span>No clear observation dates</span>}
            </div>
          </section>
        </div>

        <section className="report-block">
          <h2>Land-cover change</h2>
          {changes.length === 0 && <p className="empty-state">{report.land_cover.note || 'No land-cover change was recorded for this period.'}</p>}
          {changes.length > 0 && (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Class</th><th>Before</th><th>After</th><th>Change</th><th>Area change (ha)</th></tr></thead>
                <tbody>
                  {changes.map((item) => (
                    <tr key={item.class_name}>
                      <td>{item.class_name}</td>
                      <td>{formatNumber(item.from_fraction * 100, 1)}%</td>
                      <td>{formatNumber(item.to_fraction * 100, 1)}%</td>
                      <td>{formatSigned(item.delta * 100, 1)}%</td>
                      <td>{formatSigned(item.area_ha, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="feature-note">{report.land_cover.note}</p>
        </section>

        <section className="report-block">
          <h2>Disturbance alerts</h2>
          <dl className="evidence-list">
            <div><dt>Alerts in period</dt><dd>{report.alerts.count ?? 0}</dd></div>
            <div><dt>Source</dt><dd>{report.alerts.source || 'Not configured'}</dd></div>
          </dl>
          {report.alerts.items && report.alerts.items.length > 0 && (
            <ul className="plain-list">
              {report.alerts.items.map((item) => (
                <li key={`${item.date}-${item.type}`}>{item.date} · {item.type} · {formatNumber(item.area_ha, 2)} ha · {item.confidence}</li>
              ))}
            </ul>
          )}
          <p className="feature-note">{report.alerts.note}</p>
        </section>

        <section className="report-block">
          <h2>Field notes and photos</h2>
          {report.field_notes.length === 0 && report.photos.length === 0 && <p className="empty-state">No field notes or photos were recorded at the time of this report.</p>}
          <div className="timeline">
            {report.field_notes.map((entry) => (
              <div key={entry.id} className="timeline-item">
                <span className="timeline-dot" />
                <div>
                  <strong>{formatDate(entry.entry_date)} · {entry.kind.replace(/_/g, ' ')}</strong>
                  <p>{entry.note}</p>
                </div>
              </div>
            ))}
          </div>
          {report.photos.length > 0 && (
            <div className="photo-grid">
              {report.photos.map((photo) => (
                <figure key={photo.id} className="photo-tile">
                  <img src={apiUrl(photo.url)} alt={photo.caption || 'Field photo'} />
                  <figcaption>
                    <strong>{formatDate(photo.taken_date)}</strong>
                    <span>{photo.caption || photo.original_name || 'Field photo'}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>

        <section className="report-block">
          <h2>Soil records</h2>
          {report.soil.length === 0 && <p className="empty-state">No Soil Health Card or laboratory result was stored for this parcel.</p>}
          {report.soil.map((entry) => (
            <div key={entry.id} className="compact-item">
              <div>
                <strong>{entry.source} · {formatDate(entry.entry_date)}</strong>
                <span>{Object.entries(entry.values).map(([key, value]) => `${key}: ${String(value)}`).join(' · ') || 'No values'}</span>
                {entry.notes && <small>{entry.notes}</small>}
              </div>
            </div>
          ))}
        </section>

        <section className="report-block">
          <h2>Restoration progress</h2>
          {report.restoration.length === 0 && <p className="empty-state">No restoration actions were recorded.</p>}
          {report.restoration.map((action) => (
            <div key={action.id} className="restoration-report">
              <h3 className="mini-title">{action.title} · started {formatDate(action.start_date)} · target {action.target || '—'}</h3>
              {action.entries.length === 0 && <p className="feature-note">No progress updates yet.</p>}
              {action.entries.map((entry) => (
                <p key={entry.id} className="feature-note">{formatDate(entry.entry_date)} · {entry.note}</p>
              ))}
            </div>
          ))}
        </section>

        <section className="report-block">
          <h2>Data sources</h2>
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
          <p>{report.disclaimer}</p>
          <p>Before/after image links are signed and may expire. The parcel outline, dates and observations above remain part of this saved report.</p>
        </footer>
      </div>
    </div>
  );
}
