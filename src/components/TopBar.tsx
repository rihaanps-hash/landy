import type { Analysis, EeStatus, SelectedArea } from '../types';
import { centroid } from '../lib/geo';
import { formatDate } from '../lib/format';
import { firstName, initials, type Profile, type ThemeMode } from '../lib/preferences';
import { FilterIcon, MoonIcon, SearchIcon, SunIcon } from './Icons';

interface Props {
  search: string;
  onSearchChange: (value: string) => void;
  onSearch: () => void;
  startDate: string;
  endDate: string;
  onStartDate: (value: string) => void;
  onEndDate: (value: string) => void;
  onAnalyze: () => void;
  status: EeStatus | null;
  analysis: Analysis | null;
  selectedArea: SelectedArea | null;
  loading: boolean;
  onShowcase: () => void;
  showcase: boolean;
  profile: Profile;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenProfile: () => void;
}

export default function TopBar({
  search,
  onSearchChange,
  onSearch,
  startDate,
  endDate,
  onStartDate,
  onEndDate,
  onAnalyze,
  status,
  analysis,
  selectedArea,
  loading,
  onShowcase,
  showcase,
  profile,
  theme,
  onToggleTheme,
  onOpenProfile,
}: Props) {
  const coords = selectedArea ? centroid(selectedArea.geometry) : [17.385, 78.4867];
  const imageDate = analysis?.measured.latest_observation?.date;
  let modeLabel = 'CONNECTING';
  let detail = 'checking data service';
  if (status && !status.configured) {
    modeLabel = 'SAMPLE DATA';
    detail = 'labelled sample fallback';
  } else if (status && loading) {
    modeLabel = 'ANALYZING';
    detail = 'retrieving satellite data';
  } else if (status && !analysis) {
    modeLabel = 'NOT ANALYZED YET';
    detail = selectedArea ? 'press Filter & analyze' : 'select an area';
  } else if (status && imageDate) {
    modeLabel = 'ANALYZED';
    detail = `latest image ${formatDate(imageDate)}`;
  } else if (status) {
    modeLabel = 'NO CLEAR IMAGE';
    detail = 'try another date range';
  }
  const synchronized = modeLabel === 'ANALYZED';
  return (
    <header className="topbar">
      <div className="brand">
        <strong>LANDY</strong>
        <span>Welcome, {firstName(profile.name)} · {profile.role || 'land monitoring'}</span>
      </div>
      <div className="search-group">
        <label className="search-field">
          <SearchIcon width={17} height={17} />
          <input
            type="search"
            value={search}
            placeholder="Search district or coordinates (lat, lon)"
            aria-label="Search district or coordinates"
            onChange={(event) => onSearchChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') onSearch();
            }}
          />
        </label>
        <label className="date-field">
          <span>From</span>
          <input type="date" value={startDate} onChange={(event) => onStartDate(event.target.value)} aria-label="Start date" />
        </label>
        <label className="date-field">
          <span>To</span>
          <input type="date" value={endDate} onChange={(event) => onEndDate(event.target.value)} aria-label="End date" />
        </label>
        <button type="button" className="filter-button" onClick={onAnalyze} disabled={loading}>
          <FilterIcon width={17} height={17} />
          {loading ? 'Retrieving…' : 'Filter & analyze'}
        </button>
      </div>
      <div className="topbar-right">
        <button
          type="button"
          className="icon-button theme-button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? <SunIcon width={17} height={17} /> : <MoonIcon width={17} height={17} />}
        </button>
        <button
          type="button"
          className="profile-chip"
          onClick={onOpenProfile}
          aria-label={`Open ${profile.name}'s profile`}
          title={`${profile.name} · ${profile.role}`}
        >
          <span className="profile-avatar" style={{ background: profile.avatarColor }} aria-hidden="true">
            {initials(profile.name)}
          </span>
          <span className="profile-chip-text">
            <strong>{profile.name}</strong>
            <small>{profile.role}</small>
          </span>
        </button>
        <button type="button" className="text-button" onClick={onShowcase}>
          {showcase ? 'Back to dashboard' : 'Project'}
        </button>
        <div className={`sync-badge ${synchronized ? '' : 'is-offline'}`} title="Earth Engine connection status">
          <span className="sync-dot" />
          <span className="sync-text">
            <strong>{modeLabel}</strong>
            <small>
              {coords[0].toFixed(3)}°N, {coords[1].toFixed(3)}°E · {detail}
            </small>
          </span>
        </div>
      </div>
    </header>
  );
}
