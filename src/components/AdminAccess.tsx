import { useEffect, useState, type FormEvent } from 'react';
import { checkAdminKey, setAdminKey } from '../api/client';

/** Unlock box for editing. Renders nothing unless the server has an admin key set. */
export default function AdminAccess({ onNotify }: { onNotify: (message: string) => void }) {
  const [required, setRequired] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [value, setValue] = useState('');

  useEffect(() => {
    let active = true;
    checkAdminKey()
      .then((result) => {
        if (!active) return;
        setRequired(result.required);
        setUnlocked(result.ok);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (!required) return null;

  async function unlock(event: FormEvent) {
    event.preventDefault();
    const key = value.trim();
    if (!key) return;
    try {
      const result = await checkAdminKey(key);
      if (!result.ok) {
        onNotify('That admin key is not correct.');
        return;
      }
      setAdminKey(key);
      setValue('');
      setUnlocked(true);
      onNotify('Editing unlocked for this tab.');
    } catch {
      onNotify('Could not check the key. Try again.');
    }
  }

  function lock() {
    setAdminKey('');
    setUnlocked(false);
    onNotify('Editing locked.');
  }

  return (
    <div className="admin-access">
      <h3>Editing</h3>
      {unlocked ? (
        <>
          <p>Editing is unlocked in this tab.</p>
          <button type="button" className="primary-button" onClick={lock}>
            Lock editing
          </button>
        </>
      ) : (
        <form onSubmit={unlock}>
          <p>Visitors can view and analyze. Enter the admin key to create, edit or delete.</p>
          <input
            type="password"
            value={value}
            placeholder="Admin key"
            aria-label="Admin key"
            autoComplete="off"
            onChange={(event) => setValue(event.target.value)}
          />
          <button type="submit" className="primary-button" disabled={!value.trim()}>
            Unlock editing
          </button>
        </form>
      )}
    </div>
  );
}
