import { useState } from 'react';
import type { FontChoice, Preferences, Profile } from '../lib/preferences';
import { AVATAR_COLORS, DEFAULT_PROFILE, FONT_LABELS, initials } from '../lib/preferences';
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
    onNotify('Profile saved in this browser.');
  }

  function reset() {
    setDraft(DEFAULT_PROFILE);
    onSaveProfile(DEFAULT_PROFILE);
    onNotify('Profile reset to the default field monitor.');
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
          <strong>{draft.name || 'Your profile'}</strong>
          <span>{draft.role || 'Add a role'}</span>
          <small>
            {draft.organisation || 'Organisation'} · {draft.location || 'Location'}
          </small>
        </div>
        <span className="chip">{draft.units === 'imperial' ? 'IMPERIAL' : 'METRIC'}</span>
      </section>
      <p className="profile-greeting">
        <ProfileIcon width={15} height={15} />
        The dashboard greets you as <strong>{draft.name.split(/\s+/)[0] || 'there'}</strong>. These details stay in
        this browser and are never sent to the backend.
      </p>

      <h3>Personal details</h3>
      <div className="profile-form">
        <label className="field-label">
          Display name
          <input
            className="text-input"
            value={draft.name}
            maxLength={60}
            placeholder="e.g. Rihaan Sharma"
            onChange={(event) => update('name', event.target.value)}
          />
        </label>
        <label className="field-label">
          Role
          <input
            className="text-input"
            value={draft.role}
            maxLength={60}
            placeholder="e.g. Remote sensing analyst"
            onChange={(event) => update('role', event.target.value)}
          />
        </label>
        <label className="field-label">
          Organisation or farm
          <input
            className="text-input"
            value={draft.organisation}
            maxLength={80}
            placeholder="e.g. Telangana Forest Department"
            onChange={(event) => update('organisation', event.target.value)}
          />
        </label>
        <label className="field-label">
          District or location
          <input
            className="text-input"
            value={draft.location}
            maxLength={80}
            placeholder="e.g. Warangal, Telangana"
            onChange={(event) => update('location', event.target.value)}
          />
        </label>
        <label className="field-label">
          Email (optional)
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
          Phone (optional)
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
          Preferred units
          <select
            className="text-input"
            value={draft.units}
            onChange={(event) => update('units', event.target.value as Profile['units'])}
          >
            <option value="metric">Metric (hectares, °C, mm)</option>
            <option value="imperial">Imperial (acres, °F, in)</option>
          </select>
        </label>
        <label className="field-label profile-form-wide">
          Short bio
          <textarea
            className="text-input textarea"
            rows={3}
            maxLength={240}
            value={draft.bio}
            placeholder="What you monitor and why"
            onChange={(event) => update('bio', event.target.value)}
          />
        </label>
      </div>

      <div className="profile-color-row">
        <span className="field-label">Avatar colour</span>
        <div className="color-swatches" role="group" aria-label="Avatar colour">
          {AVATAR_COLORS.map((color) => (
            <button
              type="button"
              key={color}
              className={`color-swatch ${draft.avatarColor === color ? 'is-active' : ''}`}
              style={{ background: color }}
              aria-label={`Use avatar colour ${color}`}
              aria-pressed={draft.avatarColor === color}
              onClick={() => update('avatarColor', color)}
            />
          ))}
        </div>
      </div>

      <div className="form-actions profile-actions">
        <button type="button" className="primary-button" onClick={save}>
          Save profile
        </button>
        <button type="button" className="secondary-button" onClick={reset}>
          Reset
        </button>
      </div>

      <section className="appearance-panel" aria-labelledby="appearance-title">
        <div className="feature-head">
          <h3 id="appearance-title">
            <PaletteIcon width={15} height={15} /> Appearance
          </h3>
          <span className="chip">BROWSER ONLY</span>
        </div>

        <span className="field-label">Theme</span>
        <div className="segmented theme-segmented" role="group" aria-label="Theme">
          <button
            type="button"
            className={preferences.theme === 'light' ? 'is-active' : ''}
            onClick={() => onPreferencesChange({ ...preferences, theme: 'light' })}
          >
            <SunIcon width={14} height={14} /> Light
          </button>
          <button
            type="button"
            className={preferences.theme === 'dark' ? 'is-active' : ''}
            onClick={() => onPreferencesChange({ ...preferences, theme: 'dark' })}
          >
            <MoonIcon width={14} height={14} /> Dark
          </button>
        </div>

        <span className="field-label">Font</span>
        <div className="font-options" role="group" aria-label="Font">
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
              <small>Monitor 2025 · NDVI 0.71 · 1,248 ha</small>
            </button>
          ))}
        </div>
        <p className="panel-footnote">
          Theme and font are saved in this browser only. Choose the option that is most comfortable to read.
        </p>
      </section>
    </div>
  );
}
