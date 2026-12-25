import { useEffect, useState } from 'react';

import { apiDelete, apiGet, apiPost, apiUpload, apiUrl } from '../api/client';
import type { NotebookEntry, Parcel, PhotoRecord } from '../types';
import { formatLocalDate, translateLabel } from '../lib/i18n';
import { useLanguage } from '../lib/language';

interface Props {
  parcel: Parcel | null;
  onNotify: (message: string) => void;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

const KINDS = [
  { value: 'field_check', key: 'kindVisited' as const },
  { value: 'alert_response', key: 'kindSignal' as const },
  { value: 'restoration', key: 'kindCareKind' as const },
  { value: 'soil', key: 'kindSoilSample' as const },
  { value: 'other', key: 'kindOther' as const },
];

export default function NotebookPanel({ parcel, onNotify }: Props) {
  const { language, t: tr } = useLanguage();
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
    return <p className="empty-state">{tr('chooseFirst')}</p>;
  }

  async function addEntry() {
    if (!note.trim()) {
      onNotify(tr('writeNoteFirst'));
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
      onNotify(tr('fieldNoteSaved'));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : tr('noteSaveFailed'));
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
      onNotify(tr('photoSaved'));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : tr('photoSaveFailed'));
    } finally {
      setUploading(false);
    }
  }

  async function removeEntry(entry: NotebookEntry) {
    try {
      await apiDelete(`/api/notebook/${entry.id}`);
      setEntries((previous) => previous.filter((item) => item.id !== entry.id));
      onNotify(tr('noteRemoved'));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : tr('noteRemoveFailed'));
    }
  }

  async function removePhoto(photo: PhotoRecord) {
    try {
      await apiDelete(`/api/photos/${photo.id}`);
      setPhotos((previous) => previous.filter((item) => item.id !== photo.id));
      onNotify(tr('photoRemoved'));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : tr('photoRemoveFailed'));
    }
  }

  return (
    <div className="feature-stack">
      <section className="feature-card">
        <div className="feature-head"><h3>{parcel.name} · {tr('fieldNotes')}</h3></div>
        <div className="form-grid">
          <label className="field-label">{tr('visitDate')}
            <input type="date" className="text-input" value={entryDate} onChange={(event) => setEntryDate(event.target.value)} />
          </label>
          <label className="field-label">{tr('type')}
            <select className="text-input" value={kind} onChange={(event) => setKind(event.target.value)}>
              {KINDS.map((item) => <option key={item.value} value={item.value}>{tr(item.key)}</option>)}
            </select>
          </label>
        </div>
        <label className="field-label" htmlFor="field-note">{tr('noteText')}</label>
        <textarea
          id="field-note"
          className="text-input textarea"
          rows={4}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={tr('notePlaceholder')}
        />
        <button type="button" className="primary-button" onClick={() => void addEntry()} disabled={saving}>
          {saving ? tr('saving') : tr('saveFieldCheck')}
        </button>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>{tr('datedPhotos')}</h3></div>
        <div className="form-row">
          <input className="text-input" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder={tr('photoCaption')} />
          <input type="date" className="text-input date-input" value={photoDate} onChange={(event) => setPhotoDate(event.target.value)} />
        </div>
        <label className={`file-button ${uploading ? 'is-disabled' : ''}`}>
          {uploading ? tr('uploading') : tr('addPhoto')}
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
        {photos.length === 0 && <p className="empty-state">{tr('noPhotos')}</p>}
        {photos.length > 0 && (
          <div className="photo-grid">
            {photos.map((photo) => (
              <figure key={photo.id} className="photo-tile">
                <img src={apiUrl(photo.url)} alt={photo.caption || tr('fieldPhoto')} />
                <figcaption>
                  <strong>{formatLocalDate(photo.taken_date, language)}</strong>
                  <span>{photo.caption || photo.original_name || tr('fieldPhoto')}</span>
                  <button type="button" className="text-button danger" onClick={() => void removePhoto(photo)}>{tr('remove')}</button>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
        <p className="feature-note">{tr('photosStorageNote')}</p>
      </section>

      <section className="feature-card">
        <div className="feature-head"><h3>{tr('notebookHistory')}</h3></div>
        {entries.length === 0 && <p className="empty-state">{tr('noNotes')}</p>}
        <div className="timeline">
          {entries.map((entry) => (
            <div key={entry.id} className="timeline-item">
              <span className="timeline-dot" />
              <div>
                <strong>{formatLocalDate(entry.entry_date, language)} · {translateLabel(language, entry.kind)}</strong>
                <p>{entry.note}</p>
                <button type="button" className="text-button danger" onClick={() => void removeEntry(entry)}>{tr('remove')}</button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
