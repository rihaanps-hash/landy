import { useEffect, useState } from 'react';

import { apiDelete, apiGet, apiPatch, apiPost } from '../api/client';
import type { Analysis, Parcel, SelectedArea, SoilEntry } from '../types';
import { approximateAreaHa } from '../lib/geo';
import { formatLocalDate, formatLocalNumber, translateLabel } from '../lib/i18n';
import { useLanguage } from '../lib/language';
import MonitoringDetails from './MonitoringDetails';
import { RefreshIcon } from './Icons';

interface Props {
  parcels: Parcel[];
  sampleParcels: Parcel[];
  demoMode: boolean;
  onToggleDemo: () => void;
  selectedParcel: Parcel | null;
  selectedArea: SelectedArea | null;
  analysis: Analysis | null;
  loading: boolean;
  onSelect: (parcel: Parcel) => void;
  onSaveArea: (name: string) => Promise<void>;
  onDelete: (parcel: Parcel) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotify: (message: string) => void;
}

export default function ParcelsPanel({
  parcels,
  sampleParcels,
  demoMode,
  onToggleDemo,
  selectedParcel,
  selectedArea,
  analysis,
  loading,
  onSelect,
  onSaveArea,
  onDelete,
  onRefresh,
  onNotify,
}: Props) {
  const { language, t: tr } = useLanguage();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [importName, setImportName] = useState('');
  const [importing, setImporting] = useState(false);
  const [notes, setNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [soilEntries, setSoilEntries] = useState<SoilEntry[]>([]);
  const [soilSource, setSoilSource] = useState('Soil Health Card');
  const SOIL_SOURCES = [
    { value: 'Soil Health Card', key: 'soilSourceCard' as const },
    { value: 'Laboratory result', key: 'soilSourceLab' as const },
    { value: 'Farmer observation', key: 'soilSourceFarmer' as const },
  ];
  const [soilDate, setSoilDate] = useState('');
  const [soilPh, setSoilPh] = useState('');
  const [soilCarbon, setSoilCarbon] = useState('');
  const [soilN, setSoilN] = useState('');
  const [soilP, setSoilP] = useState('');
  const [soilK, setSoilK] = useState('');
  const [soilNotes, setSoilNotes] = useState('');
  const [soilSaving, setSoilSaving] = useState(false);

  useEffect(() => {
    setNotes(selectedParcel?.notes || '');
  }, [selectedParcel?.id, selectedParcel?.notes]);

  useEffect(() => {
    if (!selectedParcel) {
      setSoilEntries([]);
      return;
    }
    let active = true;
    apiGet<{ entries: SoilEntry[] }>(`/api/parcels/${selectedParcel.id}/soil`)
      .then((payload) => {
        if (active) setSoilEntries(payload.entries);
      })
      .catch(() => {
        if (active) setSoilEntries([]);
      });
    return () => {
      active = false;
    };
  }, [selectedParcel?.id]);

  async function saveCurrentArea() {
    if (!selectedArea) {
      onNotify(tr('chooseAreaFirst'));
      return;
    }
    const label = name.trim() || (selectedArea.name === tr('drawnArea') ? '' : selectedArea.name);
    if (!label) {
      onNotify(tr('nameFieldFirst'));
      return;
    }
    setSaving(true);
    try {
      await onSaveArea(label);
      setName('');
    } finally {
      setSaving(false);
    }
  }

  async function importFile(file: File | null) {
    if (!file) return;
    setImporting(true);
    try {
      const content = await file.text();
      const format = file.name.toLowerCase().endsWith('.kml') ? 'kml' : 'geojson';
      await apiPost<Parcel>('/api/parcels/import', {
        name: importName.trim() || file.name.replace(/\.[^.]+$/, ''),
        format,
        content,
      });
      setImportName('');
      await onRefresh();
      onNotify(tr('fieldAdded'));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : tr('fieldImportFailed'));
    } finally {
      setImporting(false);
    }
  }

  async function saveNotes() {
    if (!selectedParcel) return;
    setSavingNotes(true);
    try {
      await apiPatch(`/api/parcels/${selectedParcel.id}`, { notes });
      await onRefresh();
      onNotify(tr('fieldNoteSaved'));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : tr('noteSaveFailedParcel'));
    } finally {
      setSavingNotes(false);
    }
  }

  async function addSoil() {
    if (!selectedParcel) return;
    const values: Record<string, string | number> = {};
    if (soilPh.trim()) values.pH = Number(soilPh);
    if (soilCarbon.trim()) values.organic_carbon = soilCarbon.trim();
    if (soilN.trim()) values.nitrogen = soilN.trim();
    if (soilP.trim()) values.phosphorus = soilP.trim();
    if (soilK.trim()) values.potassium = soilK.trim();
    if (Object.keys(values).length === 0) {
      onNotify(tr('enterSoilValue'));
      return;
    }
    setSoilSaving(true);
    try {
      const entry = await apiPost<SoilEntry>(`/api/parcels/${selectedParcel.id}/soil`, {
        source: soilSource,
        entryDate: soilDate || undefined,
        values,
        notes: soilNotes,
      });
      setSoilEntries((previous) => [entry, ...previous]);
      setSoilPh('');
      setSoilCarbon('');
      setSoilN('');
      setSoilP('');
      setSoilK('');
      setSoilNotes('');
      onNotify(tr('soilResultSaved'));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : tr('soilSaveFailed'));
    } finally {
      setSoilSaving(false);
    }
  }

  async function removeSoil(entry: SoilEntry) {
    try {
      await apiDelete(`/api/soil/${entry.id}`);
      setSoilEntries((previous) => previous.filter((item) => item.id !== entry.id));
      onNotify(tr('soilRecordRemoved'));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : tr('soilRemoveFailed'));
    }
  }

  return (
    <div className="feature-stack">
      <section className="feature-card">
        <div className="feature-head">
          <h3>{tr('myFields')}</h3>
          <button type="button" className="ghost-button" onClick={() => onRefresh()} aria-label={tr('refresh')}>
            <RefreshIcon width={16} height={16} />
          </button>
        </div>
        {parcels.length === 0 && <p className="empty-state">{tr('noFieldsSaved')}</p>}
        <div className="parcel-list">
          {parcels.map((parcel) => (
            <div key={parcel.id} className={`parcel-item ${selectedParcel?.id === parcel.id ? 'is-active' : ''}`}>
              <button type="button" className="parcel-main" onClick={() => onSelect(parcel)}>
                <strong>{parcel.name}</strong>
                <span>
                  {formatLocalNumber(language, parcel.area_ha, 1)} {tr('areaUnitShort')} · {parcel.source} · {tr('lastPicturePrefix')} {formatLocalDate(parcel.last_image_date, language)}
                </span>
                {parcel.notes && <small>{parcel.notes}</small>}
              </button>
              <div className="parcel-actions">
                <button type="button" className="text-button" onClick={() => onSelect(parcel)} disabled={loading}>
                  {loading && selectedParcel?.id === parcel.id ? tr('checking') : tr('checkField')}
                </button>
                <button
                  type="button"
                  className="text-button danger"
                  onClick={() => {
                    if (window.confirm(`${tr('deleteFieldConfirm')} “${parcel.name}”?`)) {
                      void onDelete(parcel);
                    }
                  }}
                >
                  {tr('delete')}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="feature-card">
        <div className="feature-head">
          <h3>{tr('examples')}</h3>
          <button type="button" className="ghost-button" onClick={onToggleDemo}>
            {demoMode ? tr('exampleViewOn') : tr('exampleViewOff')}
          </button>
        </div>
        <p className="feature-note">{tr('exampleNote')}</p>
        {sampleParcels.length === 0 ? (
          <p className="empty-state">{tr('dateUnavailable')}</p>
        ) : (
          <div className="parcel-list">
            {sampleParcels.map((parcel) => (
              <div key={parcel.id} className={`parcel-item ${selectedParcel?.id === parcel.id ? 'is-active' : ''}`}>
                <button type="button" className="parcel-main" onClick={() => onSelect(parcel)}>
                  <strong>{parcel.name} · {tr('sampleChip')}</strong>
                  <span>{formatLocalNumber(language, parcel.area_ha, 1)} {tr('areaUnitShort')} · {tr('readOnly')}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>{tr('saveMapArea')}</h3></div>
        <p className="feature-note">
          {selectedArea
            ? `${selectedArea.name} · ${formatLocalNumber(language, approximateAreaHa(selectedArea.geometry), 1)} ${tr('areaUnitShort')}`
            : tr('nothingSelected')}
        </p>
        <div className="form-row">
          <input
            className="text-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={tr('fieldName')}
            maxLength={120}
          />
          <button type="button" className="primary-button" onClick={saveCurrentArea} disabled={saving || !selectedArea}>
            {saving ? tr('saving') : tr('saveField')}
          </button>
        </div>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>{tr('importFile')} (GeoJSON / KML)</h3></div>
        <div className="form-row">
          <input
            className="text-input"
            value={importName}
            onChange={(event) => setImportName(event.target.value)}
            placeholder={`${tr('fieldName')} ${tr('optionalLabel')}`}
          />
        </div>
        <label className={`file-button ${importing ? 'is-disabled' : ''}`}>
          {importing ? tr('importing') : tr('choosePolygonFile')}
          <input
            type="file"
            accept=".geojson,.json,.kml,application/geo+json,application/vnd.google-earth.kml+xml"
            disabled={importing}
            onChange={(event) => {
              void importFile(event.target.files?.[0] || null);
              event.target.value = '';
            }}
          />
        </label>
        <p className="feature-note">{tr('importNote')}</p>
      </section>

      {selectedParcel && (
        <section className="feature-card">
          <div className="feature-head">
            <h3>{selectedParcel.name}</h3>
            {selectedParcel.source === 'sample' && <span className="chip">{tr('sampleChip')}</span>}
          </div>
          <div className="feature-facts">
            <div className="feature-fact"><span>{tr('area')}</span><strong>{formatLocalNumber(language, selectedParcel.area_ha, 1)} {tr('areaUnitShort')}</strong></div>
            <div className="feature-fact"><span>{tr('lastPicture')}</span><strong>{formatLocalDate(selectedParcel.last_image_date, language)}</strong></div>
            <div className="feature-fact"><span>{tr('centreShort')}</span><strong>{selectedParcel.centroid.lat != null ? `${formatLocalNumber(language, selectedParcel.centroid.lat, 4)}, ${formatLocalNumber(language, selectedParcel.centroid.lon, 4)}` : '—'}</strong></div>
            <div className="feature-fact"><span>{tr('sourceShort')}</span><strong>{translateLabel(language, selectedParcel.source)}</strong></div>
          </div>
          <label className="field-label" htmlFor="parcel-notes">{tr('fieldNotesLabel')}</label>
          <textarea id="parcel-notes" className="text-input textarea" value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} />
          <div className="form-row form-actions">
            <button type="button" className="primary-button" onClick={() => void saveNotes()} disabled={savingNotes}>
              {savingNotes ? tr('saving') : tr('save')}
            </button>
            <button type="button" className="ghost-button" onClick={() => onSelect(selectedParcel)} disabled={loading}>
              {loading ? tr('checking') : tr('checkNewPictures')}
            </button>
          </div>
        </section>
      )}

      {selectedParcel && analysis && analysis.parcel_id === selectedParcel.id && (
        <MonitoringDetails analysis={analysis} />
      )}

      {selectedParcel && (
        <section className="feature-card">
          <div className="feature-head"><h3>{tr('soilCard')}</h3></div>
          {soilEntries.length > 0 ? (
            <div className="compact-list">
              {soilEntries.map((entry) => (
                <div key={entry.id} className="compact-item">
                  <div>
                    <strong>{entry.source} · {formatLocalDate(entry.entry_date, language)}</strong>
                    <span>
                      {Object.entries(entry.values).map(([key, value]) => `${translateLabel(language, key)}: ${String(value)}`).join(' · ') || tr('noValues')}
                    </span>
                    {entry.notes && <small>{entry.notes}</small>}
                  </div>
                  <button type="button" className="text-button danger" onClick={() => void removeSoil(entry)}>{tr('remove')}</button>
                </div>
              ))}
            </div>
          ) : (
            <p className="empty-state">{tr('noSoilYet')}</p>
          )}
          <div className="form-grid">
            <label className="field-label">{tr('soilSourceLabel')}
              <select className="text-input" value={soilSource} onChange={(event) => setSoilSource(event.target.value)}>
                {SOIL_SOURCES.map((item) => <option key={item.value} value={item.value}>{tr(item.key)}</option>)}
              </select>
            </label>
            <label className="field-label">{tr('dateLabel')}
              <input type="date" className="text-input" value={soilDate} onChange={(event) => setSoilDate(event.target.value)} />
            </label>
            <label className="field-label">{tr('phLabel')}
              <input className="text-input" inputMode="decimal" value={soilPh} onChange={(event) => setSoilPh(event.target.value)} placeholder="e.g. 6.8" />
            </label>
            <label className="field-label">{tr('organicCarbon')}
              <input className="text-input" value={soilCarbon} onChange={(event) => setSoilCarbon(event.target.value)} placeholder="e.g. 0.42%" />
            </label>
            <label className="field-label">{tr('nitrogenShort')}
              <input className="text-input" value={soilN} onChange={(event) => setSoilN(event.target.value)} placeholder="e.g. low" />
            </label>
            <label className="field-label">{tr('phosphorusShort')}
              <input className="text-input" value={soilP} onChange={(event) => setSoilP(event.target.value)} placeholder="kg/ha" />
            </label>
            <label className="field-label">{tr('potassiumShort')}
              <input className="text-input" value={soilK} onChange={(event) => setSoilK(event.target.value)} placeholder="kg/ha" />
            </label>
          </div>
          <label className="field-label" htmlFor="soil-notes">{tr('notesLabel')}</label>
          <textarea id="soil-notes" className="text-input textarea" rows={2} value={soilNotes} onChange={(event) => setSoilNotes(event.target.value)} />
          <button type="button" className="primary-button" onClick={() => void addSoil()} disabled={soilSaving}>
            {soilSaving ? tr('saving') : tr('addSoilResult')}
          </button>
        </section>
      )}
    </div>
  );
}
