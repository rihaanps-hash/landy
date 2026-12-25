import { useEffect, useState } from 'react';

import { apiDelete, apiGet, apiPost } from '../api/client';
import type { Parcel, ReportSummary } from '../types';
import { formatLocalDate, formatLocalNumber } from '../lib/i18n';
import { useLanguage } from '../lib/language';

interface Props {
  parcel: Parcel | null;
  onNotify: (message: string) => void;
}

function shareLink(token: string): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}#report/${token}`;
}

export default function ReportsPanel({ parcel, onNotify }: Props) {
  const { language, t: tr } = useLanguage();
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
    return <p className="empty-state">{tr('chooseFirst')}</p>;
  }

  async function createReport() {
    setCreating(true);
    try {
      const report = await apiPost<ReportSummary>(`/api/parcels/${parcel!.id}/reports`, {
        title: title.trim() || undefined,
      });
      setReports((previous) => [report, ...previous]);
      setTitle('');
      onNotify(tr('reportCreated'));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : tr('reportCreateFailed'));
    } finally {
      setCreating(false);
    }
  }

  async function copyLink(token: string) {
    const link = shareLink(token);
    try {
      await navigator.clipboard.writeText(link);
      onNotify(tr('linkCopied'));
    } catch {
      onNotify(link);
    }
  }

  async function removeReport(report: ReportSummary) {
    try {
      await apiDelete(`/api/reports/${report.id}`);
      setReports((previous) => previous.filter((item) => item.id !== report.id));
      onNotify(tr('reportRemoved'));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : tr('reportRemoveFailed'));
    }
  }

  return (
    <div className="feature-stack">
      <section className="feature-card">
        <div className="feature-head"><h3>{parcel.name} · {tr('fieldReports')}</h3></div>
        <p className="feature-note">{tr('shareNote')}</p>
        <label className="field-label" htmlFor="report-title">{tr('reportTitle')} {tr('optionalLabel')}</label>
        <input
          id="report-title"
          className="text-input"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={parcel.name}
        />
        <button type="button" className="primary-button" onClick={() => void createReport()} disabled={creating}>
          {creating ? tr('buildingReport') : tr('createReport')}
        </button>
        <p className="feature-note warning-text">{tr('reportDisclaimer')}</p>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>{tr('savedReports')}</h3></div>
        {reports.length === 0 && <p className="empty-state">{tr('noReports')}</p>}
        <div className="compact-list">
          {reports.map((report) => (
            <div key={report.id} className="compact-item">
              <div>
                <strong>{report.title}</strong>
                <span>
                  {formatLocalDate(report.created_at, language)} · {formatLocalNumber(language, report.payload.estimated_affected_area_ha, 2)} {tr('areaUnitShort')}
                  {report.payload.sample ? ` · ${tr('sampleChip')}` : ''}
                </span>
                <small>{report.payload.observation.latest_image_date ? `${tr('lastPicturePrefix')} ${formatLocalDate(report.payload.observation.latest_image_date, language)}` : tr('noClearImage')}</small>
              </div>
              <div className="parcel-actions">
                <button type="button" className="text-button" onClick={() => void copyLink(report.token)}>{tr('copyLink')}</button>
                <button type="button" className="text-button" onClick={() => { window.location.hash = `report/${report.token}`; }}>{tr('open')}</button>
                <button type="button" className="text-button danger" onClick={() => void removeReport(report)}>{tr('delete')}</button>
              </div>
            </div>
          ))}
        </div>
        <p className="feature-note">{tr('reportLinksNote')}</p>
      </section>
    </div>
  );
}
