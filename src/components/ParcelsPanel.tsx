import { useEffect, useState } from 'react';

import { apiDelete, apiGet, apiPatch, apiPost } from '../api/client';
import type { Analysis, Parcel, SelectedArea, SoilEntry } from '../types';
import { approximateAreaHa } from '../lib/geo';
import { formatDate, formatNumber } from '../lib/format';
import MonitoringDetails from './MonitoringDetails';
import { RefreshIcon } from './Icons';

interface Props {
  parcels: Parcel[];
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
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [importName, setImportName] = useState('');
  const [importing, setImporting] = useState(false);
  const [notes, setNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [soilEntries, setSoilEntries] = useState<SoilEntry[]>([]);
  const [soilSource, setSoilSource] = useState('Soil Health Card');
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
      onNotify('Select or draw an area on the map first.');
      return;
    }
    const label = name.trim() || (selectedArea.name === 'Drawn area' ? '' : selectedArea.name);
    if (!label) {
      onNotify('Give the parcel a name before saving.');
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
      onNotify('Parcel imported. Select it from the list to check imagery.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The parcel could not be imported.');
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
      onNotify('Parcel note saved.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The note could not be saved.');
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
      onNotify('Enter at least one soil value.');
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
      onNotify('Soil result recorded locally.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The soil result could not be saved.');
    } finally {
      setSoilSaving(false);
    }
  }

  async function removeSoil(entry: SoilEntry) {
    try {
      await apiDelete(`/api/soil/${entry.id}`);
      setSoilEntries((previous) => previous.filter((item) => item.id !== entry.id));
      onNotify('Soil record removed.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The soil record could not be removed.');
    }
  }

  return (
    <div className="feature-stack">
      <section className="feature-card">
        <div className="feature-head">
          <h3>Saved parcels</h3>
          <button type="button" className="ghost-button" onClick={() => onRefresh()} aria-label="Refresh parcels">
            <RefreshIcon width={16} height={16} />
          </button>
        </div>
        {parcels.length === 0 && <p className="empty-state">No parcels saved yet. Draw an area on the map and save it below.</p>}
        <div className="parcel-list">
          {parcels.map((parcel) => (
            <div key={parcel.id} className={`parcel-item ${selectedParcel?.id === parcel.id ? 'is-active' : ''}`}>
              <button type="button" className="parcel-main" onClick={() => onSelect(parcel)}>
                <strong>{parcel.name}</strong>
                <span>
                  {formatNumber(parcel.area_ha, 1)} ha · {parcel.source} · latest image {formatDate(parcel.last_image_date)}
                </span>
                {parcel.notes && <small>{parcel.notes}</small>}
              </button>
              <div className="parcel-actions">
                <button type="button" className="text-button" onClick={() => onSelect(parcel)} disabled={loading}>
                  {loading && selectedParcel?.id === parcel.id ? 'Checking…' : 'Check imagery'}
                </button>
                <button
                  type="button"
                  className="text-button danger"
                  onClick={() => {
                    if (window.confirm(`Delete “${parcel.name}” and its local notes, photos and reports?`)) {
                      void onDelete(parcel);
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>Save the current map area</h3></div>
        <p className="feature-note">
          {selectedArea
            ? `${selectedArea.name} · ${formatNumber(approximateAreaHa(selectedArea.geometry), 1)} ha selected on the map.`
            : 'Nothing is selected on the map.'}
        </p>
        <div className="form-row">
          <input
            className="text-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Parcel name"
            maxLength={120}
          />
          <button type="button" className="primary-button" onClick={saveCurrentArea} disabled={saving || !selectedArea}>
            {saving ? 'Saving…' : 'Save parcel'}
          </button>
        </div>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>Import GeoJSON or KML</h3></div>
        <div className="form-row">
          <input
            className="text-input"
            value={importName}
            onChange={(event) => setImportName(event.target.value)}
            placeholder="Parcel name (optional)"
          />
        </div>
        <label className={`file-button ${importing ? 'is-disabled' : ''}`}>
          {importing ? 'Importing…' : 'Choose polygon file'}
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
        <p className="feature-note">Polygon and MultiPolygon only. The file stays on this device and is sent only to the local backend.</p>
      </section>

      {selectedParcel && (
        <section className="feature-card">
          <div className="feature-head">
            <h3>{selectedParcel.name}</h3>
            {selectedParcel.source === 'sample' && <span className="chip">SAMPLE PARCEL</span>}
          </div>
          <div className="feature-facts">
            <div className="feature-fact"><span>Area</span><strong>{formatNumber(selectedParcel.area_ha, 1)} ha</strong></div>
            <div className="feature-fact"><span>Last image</span><strong>{formatDate(selectedParcel.last_image_date)}</strong></div>
            <div className="feature-fact"><span>Centre</span><strong>{selectedParcel.centroid.lat != null ? `${formatNumber(selectedParcel.centroid.lat, 4)}, ${formatNumber(selectedParcel.centroid.lon, 4)}` : '—'}</strong></div>
            <div className="feature-fact"><span>Source</span><strong>{selectedParcel.source}</strong></div>
          </div>
          <label className="field-label" htmlFor="parcel-notes">Parcel notes</label>
          <textarea id="parcel-notes" className="text-input textarea" value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} />
          <div className="form-row form-actions">
            <button type="button" className="primary-button" onClick={() => void saveNotes()} disabled={savingNotes}>
              {savingNotes ? 'Saving…' : 'Save note'}
            </button>
            <button type="button" className="ghost-button" onClick={() => onSelect(selectedParcel)} disabled={loading}>
              {loading ? 'Checking…' : 'Check for new imagery'}
            </button>
          </div>
        </section>
      )}

      {selectedParcel && analysis && analysis.parcel_id === selectedParcel.id && (
        <MonitoringDetails analysis={analysis} />
      )}

      {selectedParcel && (
        <section className="feature-card">
          <div className="feature-head"><h3>Soil Health Card / lab result</h3></div>
          {soilEntries.length > 0 ? (
            <div className="compact-list">
              {soilEntries.map((entry) => (
                <div key={entry.id} className="compact-item">
                  <div>
                    <strong>{entry.source} · {formatDate(entry.entry_date)}</strong>
                    <span>
                      {Object.entries(entry.values).map(([key, value]) => `${key}: ${String(value)}`).join(' · ') || 'No values'}
                    </span>
                    {entry.notes && <small>{entry.notes}</small>}
                  </div>
                  <button type="button" className="text-button danger" onClick={() => void removeSoil(entry)}>Remove</button>
                </div>
              ))}
            </div>
          ) : (
            <p className="empty-state">No Soil Health Card or lab result stored for this parcel.</p>
          )}
          <div className="form-grid">
            <label className="field-label">Source
              <select className="text-input" value={soilSource} onChange={(event) => setSoilSource(event.target.value)}>
                <option>Soil Health Card</option>
                <option>Laboratory result</option>
                <option>Farmer observation</option>
              </select>
            </label>
            <label className="field-label">Date
              <input type="date" className="text-input" value={soilDate} onChange={(event) => setSoilDate(event.target.value)} />
            </label>
            <label className="field-label">pH
              <input className="text-input" inputMode="decimal" value={soilPh} onChange={(event) => setSoilPh(event.target.value)} placeholder="e.g. 6.8" />
            </label>
            <label className="field-label">Organic carbon
              <input className="text-input" value={soilCarbon} onChange={(event) => setSoilCarbon(event.target.value)} placeholder="e.g. 0.42%" />
            </label>
            <label className="field-label">Nitrogen
              <input className="text-input" value={soilN} onChange={(event) => setSoilN(event.target.value)} placeholder="e.g. low" />
            </label>
            <label className="field-label">Phosphorus
              <input className="text-input" value={soilP} onChange={(event) => setSoilP(event.target.value)} placeholder="kg/ha" />
            </label>
            <label className="field-label">Potassium
              <input className="text-input" value={soilK} onChange={(event) => setSoilK(event.target.value)} placeholder="kg/ha" />
            </label>
          </div>
          <label className="field-label" htmlFor="soil-notes">Notes</label>
          <textarea id="soil-notes" className="text-input textarea" rows={2} value={soilNotes} onChange={(event) => setSoilNotes(event.target.value)} />
          <button type="button" className="primary-button" onClick={() => void addSoil()} disabled={soilSaving}>
            {soilSaving ? 'Saving…' : 'Add soil result'}
          </button>
        </section>
      )}
    </div>
  );
}
