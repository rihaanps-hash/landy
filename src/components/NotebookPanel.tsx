import { useEffect, useState } from 'react';

import { apiDelete, apiGet, apiPost, apiUpload, apiUrl } from '../api/client';
import type { NotebookEntry, Parcel, PhotoRecord } from '../types';
import { formatDate } from '../lib/format';

interface Props {
  parcel: Parcel | null;
  onNotify: (message: string) => void;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

const KINDS = [
  { value: 'field_check', label: 'Field check' },
  { value: 'alert_response', label: 'Alert follow-up' },
  { value: 'restoration', label: 'Restoration visit' },
  { value: 'soil', label: 'Soil sample' },
  { value: 'other', label: 'Other' },
];

export default function NotebookPanel({ parcel, onNotify }: Props) {
  const [entries, setEntries] = useState<NotebookEntry[]>([]);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [entryDate, setEntryDate] = useState(today());
  const [kind, setKind] = useState('field_check');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [caption, setCaption] = useState('');
  const [photoDate, setPhotoDate] = useState(today());
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!parcel) {
      setEntries([]);
      setPhotos([]);
      return;
    }
    let active = true;
    Promise.all([
      apiGet<{ entries: NotebookEntry[] }>(`/api/parcels/${parcel.id}/notebook`),
      apiGet<{ photos: PhotoRecord[] }>(`/api/parcels/${parcel.id}/photos`),
    ])
      .then(([notebook, gallery]) => {
        if (!active) return;
        setEntries(notebook.entries);
        setPhotos(gallery.photos);
      })
      .catch(() => {
        if (!active) return;
        setEntries([]);
        setPhotos([]);
      });
    return () => {
      active = false;
    };
  }, [parcel?.id]);

  if (!parcel) {
    return <p className="empty-state">Select a saved parcel first, then record field checks here.</p>;
  }

  async function addEntry() {
    if (!note.trim()) {
      onNotify('Write a note before saving the field check.');
      return;
    }
    setSaving(true);
    try {
      const entry = await apiPost<NotebookEntry>(`/api/parcels/${parcel!.id}/notebook`, {
        entryDate,
        kind,
        note: note.trim(),
      });
      setEntries((previous) => [entry, ...previous]);
      setNote('');
      onNotify('Field check saved in the local notebook.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The field check could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function uploadPhoto(file: File | null, photoKind = 'field_check') {
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('caption', caption);
      form.append('takenDate', photoDate);
      form.append('kind', photoKind);
      const photo = await apiUpload<PhotoRecord>(`/api/parcels/${parcel!.id}/photos`, form);
      setPhotos((previous) => [photo, ...previous]);
      setCaption('');
      onNotify('Photo stored locally for this parcel.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The photo could not be stored.');
    } finally {
      setUploading(false);
    }
  }

  async function removeEntry(entry: NotebookEntry) {
    try {
      await apiDelete(`/api/notebook/${entry.id}`);
      setEntries((previous) => previous.filter((item) => item.id !== entry.id));
      onNotify('Field note removed.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The note could not be removed.');
    }
  }

  async function removePhoto(photo: PhotoRecord) {
    try {
      await apiDelete(`/api/photos/${photo.id}`);
      setPhotos((previous) => previous.filter((item) => item.id !== photo.id));
      onNotify('Photo removed.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The photo could not be removed.');
    }
  }

  return (
    <div className="feature-stack">
      <section className="feature-card">
        <div className="feature-head"><h3>{parcel.name} · field notebook</h3></div>
        <div className="form-grid">
          <label className="field-label">Visit date
            <input type="date" className="text-input" value={entryDate} onChange={(event) => setEntryDate(event.target.value)} />
          </label>
          <label className="field-label">Type
            <select className="text-input" value={kind} onChange={(event) => setKind(event.target.value)}>
              {KINDS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
        </div>
        <label className="field-label" htmlFor="field-note">What did you observe?</label>
        <textarea
          id="field-note"
          className="text-input textarea"
          rows={4}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="e.g. Walked the northern boundary. No new clearing seen. Two boundary stones moved."
        />
        <button type="button" className="primary-button" onClick={() => void addEntry()} disabled={saving}>
          {saving ? 'Saving…' : 'Save field check'}
        </button>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>Dated photos</h3></div>
        <div className="form-row">
          <input className="text-input" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Photo caption" />
          <input type="date" className="text-input date-input" value={photoDate} onChange={(event) => setPhotoDate(event.target.value)} />
        </div>
        <label className={`file-button ${uploading ? 'is-disabled' : ''}`}>
          {uploading ? 'Uploading…' : 'Add a field photo'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading}
            onChange={(event) => {
              void uploadPhoto(event.target.files?.[0] || null);
              event.target.value = '';
            }}
          />
        </label>
        {photos.length > 0 && (
          <div className="photo-grid">
            {photos.map((photo) => (
              <figure key={photo.id} className="photo-tile">
                <img src={apiUrl(photo.url)} alt={photo.caption || 'Field photo'} />
                <figcaption>
                  <strong>{formatDate(photo.taken_date)}</strong>
                  <span>{photo.caption || photo.original_name || 'Field photo'}</span>
                  <button type="button" className="text-button danger" onClick={() => void removePhoto(photo)}>Remove</button>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
        <p className="feature-note">Photos are stored by the configured backend (local disk, or temporary serverless storage). They are not uploaded to a third party.</p>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>Notebook history</h3></div>
        {entries.length === 0 && <p className="empty-state">No field checks recorded for this parcel yet.</p>}
        <div className="timeline">
          {entries.map((entry) => (
            <div key={entry.id} className="timeline-item">
              <span className="timeline-dot" />
              <div>
                <strong>{formatDate(entry.entry_date)} · {entry.kind.replace(/_/g, ' ')}</strong>
                <p>{entry.note}</p>
                <button type="button" className="text-button danger" onClick={() => void removeEntry(entry)}>Remove</button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
