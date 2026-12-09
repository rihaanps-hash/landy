import { useEffect, useState } from 'react';

import { apiDelete, apiGet, apiPost } from '../api/client';
import type { Parcel, ReportSummary } from '../types';
import { formatDate, formatNumber } from '../lib/format';

interface Props {
  parcel: Parcel | null;
  onNotify: (message: string) => void;
}

function shareLink(token: string): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}#report/${token}`;
}

export default function ReportsPanel({ parcel, onNotify }: Props) {
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');

  useEffect(() => {
    if (!parcel) {
      setReports([]);
      return;
    }
    let active = true;
    apiGet<{ reports: ReportSummary[] }>(`/api/parcels/${parcel.id}/reports`)
      .then((payload) => {
        if (active) setReports(payload.reports);
      })
      .catch(() => {
        if (active) setReports([]);
      });
    return () => {
      active = false;
    };
  }, [parcel?.id]);

  if (!parcel) {
    return <p className="empty-state">Select a saved parcel first. Reports are built from that parcel's latest monitoring data.</p>;
  }

  async function createReport() {
    setCreating(true);
    try {
      const report = await apiPost<ReportSummary>(`/api/parcels/${parcel!.id}/reports`, {
        title: title.trim() || undefined,
      });
      setReports((previous) => [report, ...previous]);
      setTitle('');
      onNotify('Report created. Use the share button to copy its link.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The report could not be created.');
    } finally {
      setCreating(false);
    }
  }

  async function copyLink(token: string) {
    const link = shareLink(token);
    try {
      await navigator.clipboard.writeText(link);
      onNotify('Report link copied to the clipboard.');
    } catch {
      onNotify(link);
    }
  }

  async function removeReport(report: ReportSummary) {
    try {
      await apiDelete(`/api/reports/${report.id}`);
      setReports((previous) => previous.filter((item) => item.id !== report.id));
      onNotify('Report removed.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The report could not be removed.');
    }
  }

  return (
    <div className="feature-stack">
      <section className="feature-card">
        <div className="feature-head"><h3>{parcel.name} · incident reports</h3></div>
        <p className="feature-note">
          A report combines the parcel boundary, latest available imagery dates, before/after imagery,
          land-cover change, estimated affected area, confidence, field notes and photos.
        </p>
        <label className="field-label" htmlFor="report-title">Report title (optional)</label>
        <input
          id="report-title"
          className="text-input"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={`${parcel.name} · land-monitoring report`}
        />
        <button type="button" className="primary-button" onClick={() => void createReport()} disabled={creating}>
          {creating ? 'Building report…' : 'Create shareable report'}
        </button>
        <p className="feature-note warning-text">Alerts are signals for investigation, never proof of illegal activity.</p>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>Saved reports</h3></div>
        {reports.length === 0 && <p className="empty-state">No reports have been created for this parcel yet.</p>}
        <div className="compact-list">
          {reports.map((report) => (
            <div key={report.id} className="compact-item">
              <div>
                <strong>{report.title}</strong>
                <span>
                  {formatDate(report.created_at)} · {formatNumber(report.payload.estimated_affected_area_ha, 2)} ha estimated affected
                  {report.payload.sample ? ' · SAMPLE' : ''}
                </span>
                <small>{report.payload.observation.latest_image_date ? `Latest image ${formatDate(report.payload.observation.latest_image_date)}` : 'No clear image date'}</small>
              </div>
              <div className="parcel-actions">
                <button type="button" className="text-button" onClick={() => void copyLink(report.token)}>Copy link</button>
                <button type="button" className="text-button" onClick={() => { window.location.hash = `report/${report.token}`; }}>Open</button>
                <button type="button" className="text-button danger" onClick={() => void removeReport(report)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
        <p className="feature-note">Each link carries a saved snapshot, so it keeps working across backend instances. Field photos stay on this backend and may be unavailable later.</p>
      </section>
    </div>
  );
}
