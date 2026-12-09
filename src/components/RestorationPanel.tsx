import { useEffect, useState } from 'react';

import { apiDelete, apiGet, apiPost, apiUpload, apiUrl } from '../api/client';
import type { Parcel, PhotoRecord, RestorationAction, RestorationEntry } from '../types';
import { formatDate } from '../lib/format';

interface Props {
  parcel: Parcel | null;
  onNotify: (message: string) => void;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function ActionCard({
  action,
  photos,
  onNotify,
  onChanged,
}: {
  action: RestorationAction;
  photos: PhotoRecord[];
  onNotify: (message: string) => void;
  onChanged: () => void;
}) {
  const [entryDate, setEntryDate] = useState(today());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function addEntry(file: File | null) {
    if (!note.trim() && !file) {
      onNotify('Add a note or a photo for this restoration visit.');
      return;
    }
    setSaving(true);
    try {
      let photoId: string | undefined;
      if (file) {
        setUploading(true);
        const form = new FormData();
        form.append('file', file);
        form.append('caption', `${action.title} · ${entryDate}`);
        form.append('takenDate', entryDate);
        form.append('kind', 'restoration');
        const photo = await apiUpload<PhotoRecord>(`/api/parcels/${action.parcel_id}/photos`, form);
        photoId = photo.id;
        setUploading(false);
      }
      const entry = await apiPost<RestorationEntry>(`/api/restoration/${action.id}/entries`, {
        entryDate,
        note: note.trim() || 'Restoration progress photo.',
        photoId,
      });
      setNote('');
      onChanged();
      onNotify(`Restoration update saved${entry.photo_id ? ' with a photo' : ''}.`);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The restoration update could not be saved.');
    } finally {
      setUploading(false);
      setSaving(false);
    }
  }

  async function removeAction() {
    if (!window.confirm(`Delete the restoration action “${action.title}” and its updates?`)) return;
    try {
      await apiDelete(`/api/restoration/${action.id}`);
      onChanged();
      onNotify('Restoration action removed.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The restoration action could not be removed.');
    }
  }

  const photoById = new Map(photos.map((photo) => [photo.id, photo]));

  return (
    <section className="feature-card">
      <div className="feature-head">
        <h3>{action.title}</h3>
        <span className="chip">{action.action_type.replace(/_/g, ' ')}</span>
      </div>
      <div className="feature-facts">
        <div className="feature-fact"><span>Started</span><strong>{formatDate(action.start_date)}</strong></div>
        <div className="feature-fact"><span>Target</span><strong>{action.target || '—'}</strong></div>
        <div className="feature-fact"><span>Updates</span><strong>{action.entries.length}</strong></div>
        <div className="feature-fact"><span>Status</span><strong>{action.status}</strong></div>
      </div>
      {action.notes && <p className="feature-note">{action.notes}</p>}

      <div className="timeline">
        {action.entries.length === 0 && <p className="empty-state">No progress updates yet.</p>}
        {action.entries.map((entry) => {
          const photo = entry.photo_id ? photoById.get(entry.photo_id) : undefined;
          return (
            <div key={entry.id} className="timeline-item">
              <span className="timeline-dot" />
              <div>
                <strong>{formatDate(entry.entry_date)}</strong>
                <p>{entry.note}</p>
                {photo && <img className="timeline-photo" src={apiUrl(photo.url)} alt={photo.caption || 'Restoration progress'} />}
              </div>
            </div>
          );
        })}
      </div>

      <label className="field-label">Add a dated update</label>
      <div className="form-row">
        <input type="date" className="text-input date-input" value={entryDate} onChange={(event) => setEntryDate(event.target.value)} />
      </div>
      <textarea
        className="text-input textarea"
        rows={2}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="e.g. Watered 40 saplings; 36 healthy, 4 replaced."
      />
      <div className="form-row form-actions">
        <label className={`file-button ${uploading || saving ? 'is-disabled' : ''}`}>
          {uploading ? 'Uploading…' : 'Attach photo'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading || saving}
            onChange={(event) => {
              void addEntry(event.target.files?.[0] || null);
              event.target.value = '';
            }}
          />
        </label>
        <button type="button" className="primary-button" onClick={() => void addEntry(null)} disabled={saving}>
          {saving ? 'Saving…' : 'Save update'}
        </button>
        <button type="button" className="text-button danger" onClick={() => void removeAction()}>Delete action</button>
      </div>
    </section>
  );
}

export default function RestorationPanel({ parcel, onNotify }: Props) {
  const [actions, setActions] = useState<RestorationAction[]>([]);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(today());
  const [target, setTarget] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!parcel) {
      setActions([]);
      setPhotos([]);
      return;
    }
    let active = true;
    Promise.all([
      apiGet<{ actions: RestorationAction[] }>(`/api/parcels/${parcel.id}/restoration`),
      apiGet<{ photos: PhotoRecord[] }>(`/api/parcels/${parcel.id}/photos`),
    ])
      .then(([restoration, gallery]) => {
        if (!active) return;
        setActions(restoration.actions);
        setPhotos(gallery.photos);
      })
      .catch(() => {
        if (!active) return;
        setActions([]);
        setPhotos([]);
      });
    return () => {
      active = false;
    };
  }, [parcel?.id, version]);

  if (!parcel) {
    return <p className="empty-state">Select a saved parcel first, then record restoration work such as tree planting.</p>;
  }

  async function createAction() {
    if (!title.trim()) {
      onNotify('Give the restoration action a title.');
      return;
    }
    setSaving(true);
    try {
      await apiPost(`/api/parcels/${parcel!.id}/restoration`, {
        title: title.trim(),
        actionType: 'tree_planting',
        startDate,
        target,
        notes,
      });
      setTitle('');
      setTarget('');
      setNotes('');
      setVersion((value) => value + 1);
      onNotify('Restoration action created. Add dated updates as the work progresses.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'The restoration action could not be created.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="feature-stack">
      <section className="feature-card">
        <div className="feature-head"><h3>{parcel.name} · restoration progress</h3></div>
        <p className="feature-note">
          Track tree planting, soil conservation or other restoration work with dated notes and photos.
          Progress is user-recorded; satellite vegetation trends are shown separately on the dashboard.
        </p>
        <div className="form-grid">
          <label className="field-label">Action title
            <input className="text-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Plant 100 native saplings" />
          </label>
          <label className="field-label">Start date
            <input type="date" className="text-input" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          </label>
          <label className="field-label">Target
            <input className="text-input" value={target} onChange={(event) => setTarget(event.target.value)} placeholder="e.g. 100 saplings" />
          </label>
        </div>
        <label className="field-label" htmlFor="restoration-notes">Notes</label>
        <textarea id="restoration-notes" className="text-input textarea" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
        <button type="button" className="primary-button" onClick={() => void createAction()} disabled={saving}>
          {saving ? 'Saving…' : 'Add restoration action'}
        </button>
      </section>

      {actions.length === 0 && <p className="empty-state">No restoration actions recorded for this parcel yet.</p>}
      {actions.map((action) => (
        <ActionCard
          key={action.id}
          action={action}
          photos={photos}
          onNotify={onNotify}
          onChanged={() => setVersion((value) => value + 1)}
        />
      ))}
    </div>
  );
}
