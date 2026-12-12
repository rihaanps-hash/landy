export type ThemeMode = 'light' | 'dark';
export type FontChoice = 'jakarta' | 'system' | 'serif' | 'mono';

export interface Preferences {
  theme: ThemeMode;
  font: FontChoice;
}

export interface Profile {
  name: string;
  role: string;
  organisation: string;
  location: string;
  email: string;
  phone: string;
  bio: string;
  units: 'metric' | 'imperial';
  avatarColor: string;
}

const PREFERENCES_KEY = 'landy.preferences.v1';
const PROFILE_KEY = 'landy.profile.v1';

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'light',
  font: 'jakarta',
};

export const DEFAULT_PROFILE: Profile = {
  name: 'Field monitor',
  role: 'Land analyst',
  organisation: 'LANDY workspace',
  location: 'Telangana, India',
  email: '',
  phone: '',
  bio: 'Monitoring vegetation, rainfall and land-cover change across selected parcels.',
  units: 'metric',
  avatarColor: '#0b5d45',
};

export const AVATAR_COLORS = [
  '#0b5d45',
  '#16805f',
  '#1d4ed8',
  '#7c3aed',
  '#b45309',
  '#be123c',
  '#0e7490',
  '#4d7c0f',
];

export const FONT_LABELS: Record<FontChoice, string> = {
  jakarta: 'Plus Jakarta Sans',
  system: 'System UI',
  serif: 'Classic Serif',
  mono: 'JetBrains Mono',
};

function readJson<T>(key: string): Partial<T> | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Partial<T>) : null;
  } catch {
    return null;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full storage quota should never break the app.
  }
}

export function loadPreferences(): Preferences {
  const stored = readJson<Preferences>(PREFERENCES_KEY);
  const theme: ThemeMode =
    stored?.theme === 'dark' || stored?.theme === 'light' ? stored.theme : DEFAULT_PREFERENCES.theme;
  const fonts: FontChoice[] = ['jakarta', 'system', 'serif', 'mono'];
  const font =
    stored?.font && fonts.includes(stored.font as FontChoice)
      ? (stored.font as FontChoice)
      : DEFAULT_PREFERENCES.font;
  return { theme, font };
}

export function savePreferences(preferences: Preferences): void {
  writeJson(PREFERENCES_KEY, preferences);
}

export function loadProfile(): Profile {
  const stored = readJson<Profile>(PROFILE_KEY);
  const profile: Profile = { ...DEFAULT_PROFILE };
  if (stored && typeof stored === 'object') {
    const textFields: (keyof Profile)[] = [
      'name',
      'role',
      'organisation',
      'location',
      'email',
      'phone',
      'bio',
    ];
    for (const key of textFields) {
      const value = stored[key];
      if (typeof value === 'string') {
        (profile as unknown as Record<string, unknown>)[key] = value;
      }
    }
    if (typeof stored.avatarColor === 'string' && AVATAR_COLORS.includes(stored.avatarColor)) {
      profile.avatarColor = stored.avatarColor;
    }
    if (stored.units === 'imperial' || stored.units === 'metric') {
      profile.units = stored.units;
    }
  }
  return profile;
}

export function saveProfile(profile: Profile): void {
  writeJson(PROFILE_KEY, profile);
}

export function applyPreferences(preferences: Preferences): void {
  const root = document.documentElement;
  root.dataset.theme = preferences.theme;
  root.dataset.font = preferences.font;
  root.style.colorScheme = preferences.theme;
}

export function initials(name: string): string {
  const parts = (typeof name === 'string' ? name : '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function firstName(name: string): string {
  return (typeof name === 'string' ? name : '').trim().split(/\s+/).filter(Boolean)[0] || 'there';
}
