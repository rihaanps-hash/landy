import { useEffect, useState, type FormEvent } from 'react';
import { checkAdminKey, setAdminKey } from '../api/client';
import { useLanguage } from '../lib/language';

/** Unlock box for editing. Renders nothing unless the server has an admin key set. */
export default function AdminAccess({ onNotify }: { onNotify: (message: string) => void }) {
  const { t: tr } = useLanguage();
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
        onNotify(tr('wrongAdminKey'));
        return;
      }
      setAdminKey(key);
      setValue('');
      setUnlocked(true);
      onNotify(tr('editingUnlockedText'));
    } catch {
      onNotify(tr('couldNotCheckKey'));
    }
  }

  function lock() {
    setAdminKey('');
    setUnlocked(false);
    onNotify(tr('editingLocked'));
  }

  return (
    <div className="admin-access">
      <h3>{tr('editingTitle')}</h3>
      {unlocked ? (
        <>
          <p>{tr('editingUnlockedText')}</p>
          <button type="button" className="primary-button" onClick={lock}>
            {tr('lockEditing')}
          </button>
        </>
      ) : (
        <form onSubmit={unlock}>
          <p>{tr('adminKeyHint')}</p>
          <input
            type="password"
            value={value}
            placeholder={tr('adminKey')}
            aria-label={tr('adminKey')}
            autoComplete="off"
            onChange={(event) => setValue(event.target.value)}
          />
          <button type="submit" className="primary-button" disabled={!value.trim()}>
            {tr('unlockEditing')}
          </button>
        </form>
      )}
    </div>
  );
}
