import { useState } from 'react';
import type { FontChoice, Preferences, Profile } from '../lib/preferences';
import { AVATAR_COLORS, DEFAULT_PROFILE, FONT_LABELS, initials } from '../lib/preferences';
import { useLanguage } from '../lib/language';
import { MoonIcon, PaletteIcon, ProfileIcon, SunIcon } from './Icons';

interface Props {
  profile: Profile;
  preferences: Preferences;
  onSaveProfile: (profile: Profile) => void;
  onPreferencesChange: (preferences: Preferences) => void;
  onNotify: (message: string) => void;
}

const FONT_STACK: Record<FontChoice, string> = {
  jakarta: "'Plus Jakarta Sans', system-ui, sans-serif",
  system: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "'JetBrains Mono', ui-monospace, monospace",
};

export default function ProfilePanel({
  profile,
  preferences,
  onSaveProfile,
  onPreferencesChange,
  onNotify,
}: Props) {
  const { t: tr } = useLanguage();
  const [draft, setDraft] = useState<Profile>(profile);

  function update<K extends keyof Profile>(key: K, value: Profile[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function save() {
    const cleaned: Profile = {
      ...draft,
      name: draft.name.trim() || DEFAULT_PROFILE.name,
      role: draft.role.trim() || DEFAULT_PROFILE.role,
      organisation: draft.organisation.trim() || DEFAULT_PROFILE.organisation,
      location: draft.location.trim() || DEFAULT_PROFILE.location,
      email: draft.email.trim(),
      phone: draft.phone.trim(),
      bio: draft.bio.trim(),
    };
    setDraft(cleaned);
    onSaveProfile(cleaned);
    onNotify(tr('profileSavedNote'));
  }

  function reset() {
    setDraft(DEFAULT_PROFILE);
    onSaveProfile(DEFAULT_PROFILE);
    onNotify(tr('profileResetNote'));
  }

  return (
    <div className="profile-panel">
      <section className="profile-hero">
        <span
          className="profile-avatar profile-avatar-lg"
          style={{ background: draft.avatarColor }}
          aria-hidden="true"
        >
          {initials(draft.name)}
        </span>
        <div className="profile-hero-text">
          <strong>{draft.name || tr('navProfile')}</strong>
          <span>{draft.role || tr('roleLabel')}</span>
          <small>
            {draft.organisation || tr('farmOrGroup')} · {draft.location || tr('districtOrPlace')}
          </small>
        </div>
        <span className="chip">{draft.units === 'imperial' ? tr('imperialShort') : tr('metricShort')}</span>
      </section>
      <p className="profile-greeting">
        <ProfileIcon width={15} height={15} />
        {tr('welcome')}, <strong>{draft.name.split(/\s+/)[0] || '—'}</strong>. {tr('browserOnlyChip')}.
      </p>

      <h3>{tr('yourDetails')}</h3>
      <div className="profile-form">
        <label className="field-label">
          {tr('displayName')}
          <input
            className="text-input"
            value={draft.name}
            maxLength={60}
            placeholder="e.g. Rihaan Sharma"
            onChange={(event) => update('name', event.target.value)}
          />
        </label>
        <label className="field-label">
          {tr('roleLabel')}
          <input
            className="text-input"
            value={draft.role}
            maxLength={60}
            placeholder="e.g. Farmer"
            onChange={(event) => update('role', event.target.value)}
          />
        </label>
        <label className="field-label">
          {tr('farmOrGroup')}
          <input
            className="text-input"
            value={draft.organisation}
            maxLength={80}
            placeholder="e.g. My farm"
            onChange={(event) => update('organisation', event.target.value)}
          />
        </label>
        <label className="field-label">
          {tr('districtOrPlace')}
          <input
            className="text-input"
            value={draft.location}
            maxLength={80}
            placeholder="e.g. Warangal, Telangana"
            onChange={(event) => update('location', event.target.value)}
          />
        </label>
        <label className="field-label">
          {tr('emailOptional')}
          <input
            className="text-input"
            type="email"
            value={draft.email}
            maxLength={120}
            placeholder="you@example.org"
            onChange={(event) => update('email', event.target.value)}
          />
        </label>
        <label className="field-label">
          {tr('phoneOptional')}
          <input
            className="text-input"
            type="tel"
            value={draft.phone}
            maxLength={40}
            placeholder="+91 ..."
            onChange={(event) => update('phone', event.target.value)}
          />
        </label>
        <label className="field-label profile-form-wide">
          {tr('preferredUnits')}
          <select
            className="text-input"
            value={draft.units}
            onChange={(event) => update('units', event.target.value as Profile['units'])}
          >
            <option value="metric">{tr('metricOption')}</option>
            <option value="imperial">{tr('imperialOption')}</option>
          </select>
        </label>
        <label className="field-label profile-form-wide">
          {tr('aboutYou')}
          <textarea
            className="text-input textarea"
            rows={3}
            maxLength={240}
            value={draft.bio}
            placeholder={tr('aboutYou')}
            onChange={(event) => update('bio', event.target.value)}
          />
        </label>
      </div>

      <div className="profile-color-row">
        <span className="field-label">{tr('pictureColour')}</span>
        <div className="color-swatches" role="group" aria-label={tr('pictureColour')}>
          {AVATAR_COLORS.map((color) => (
            <button
              type="button"
              key={color}
              className={`color-swatch ${draft.avatarColor === color ? 'is-active' : ''}`}
              style={{ background: color }}
              aria-label={`${tr('pictureColour')} ${color}`}
              aria-pressed={draft.avatarColor === color}
              onClick={() => update('avatarColor', color)}
            />
          ))}
        </div>
      </div>

      <div className="form-actions profile-actions">
        <button type="button" className="primary-button" onClick={save}>
          {tr('saveProfile')}
        </button>
        <button type="button" className="secondary-button" onClick={reset}>
          {tr('resetProfile')}
        </button>
      </div>

      <section className="appearance-panel" aria-labelledby="appearance-title">
        <div className="feature-head">
          <h3 id="appearance-title">
            <PaletteIcon width={15} height={15} /> {tr('appearance')}
          </h3>
          <span className="chip">{tr('browserOnlyChip')}</span>
        </div>

        <span className="field-label">{tr('themeLabel')}</span>
        <div className="segmented theme-segmented" role="group" aria-label={tr('themeLabel')}>
          <button
            type="button"
            className={preferences.theme === 'light' ? 'is-active' : ''}
            onClick={() => onPreferencesChange({ ...preferences, theme: 'light' })}
          >
            <SunIcon width={14} height={14} /> {tr('lightTheme')}
          </button>
          <button
            type="button"
            className={preferences.theme === 'dark' ? 'is-active' : ''}
            onClick={() => onPreferencesChange({ ...preferences, theme: 'dark' })}
          >
            <MoonIcon width={14} height={14} /> {tr('darkTheme')}
          </button>
        </div>

        <span className="field-label">{tr('fontLabel')}</span>
        <div className="font-options" role="group" aria-label={tr('fontLabel')}>
          {(Object.keys(FONT_LABELS) as FontChoice[]).map((font) => (
            <button
              type="button"
              key={font}
              className={`font-option ${preferences.font === font ? 'is-active' : ''}`}
              style={{ fontFamily: FONT_STACK[font] }}
              aria-pressed={preferences.font === font}
              onClick={() => onPreferencesChange({ ...preferences, font })}
            >
              <strong>{FONT_LABELS[font]}</strong>
              <small>{tr('fontSample')}</small>
            </button>
          ))}
        </div>
        <p className="panel-footnote">{tr('appearanceNote')}</p>
      </section>
    </div>
  );
}
