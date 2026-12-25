import type { Analysis, EeStatus, SelectedArea } from '../types';
import { centroid } from '../lib/geo';
import { firstName, initials, type Profile, type ThemeMode } from '../lib/preferences';
import { formatLocalDate, LANGUAGES, type Language } from '../lib/i18n';
import { useLanguage } from '../lib/language';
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
  language: Language;
  onLanguage: (language: Language) => void;
  onSimpleView: () => void;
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
  language,
  onLanguage,
  onSimpleView,
}: Props) {
  const { t: tr } = useLanguage();
  const coords = selectedArea ? centroid(selectedArea.geometry) : [17.385, 78.4867];
  const imageDate = analysis?.measured.latest_observation?.date;
  let modeLabel = tr('statusConnecting');
  let detail = '';
  if (status && !status.configured) {
    modeLabel = tr('statusSample');
    detail = tr('sampleWarning');
  } else if (status && loading) {
    modeLabel = tr('statusChecking');
    detail = tr('checking');
  } else if (status && !analysis) {
    modeLabel = tr('statusNotChecked');
    detail = selectedArea ? tr('pressCheck') : tr('chooseFirst');
  } else if (status && imageDate) {
    modeLabel = tr('statusChecked');
    detail = `${tr('latestClearPicture')} ${formatLocalDate(imageDate, language)}`;
  } else if (status) {
    modeLabel = tr('statusNoImage');
    detail = tr('tryAnotherRange');
  }
  const synchronized = Boolean(status?.configured && analysis && imageDate && !analysis.sample);
  return (
    <header className="topbar">
      <div className="brand">
        <strong>LANDY</strong>
        <span>{tr('welcome')}, {firstName(profile.name)}</span>
      </div>
      <div className="search-group">
        <label className="search-field">
          <SearchIcon width={17} height={17} />
          <input
            type="search"
            value={search}
            placeholder={tr('searchHint')}
            aria-label={tr('searchHint')}
            onChange={(event) => onSearchChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') onSearch();
            }}
          />
        </label>
        <label className="date-field">
          <span>{tr('from')}</span>
          <input type="date" value={startDate} onChange={(event) => onStartDate(event.target.value)} aria-label={tr('from')} />
        </label>
        <label className="date-field">
          <span>{tr('to')}</span>
          <input type="date" value={endDate} onChange={(event) => onEndDate(event.target.value)} aria-label={tr('to')} />
        </label>
        <button type="button" className="filter-button" onClick={onAnalyze} disabled={loading}>
          <FilterIcon width={17} height={17} />
          {loading ? tr('checking') : tr('checkArea')}
        </button>
      </div>
      <div className="topbar-right">
        <button type="button" className="simple-view-button" onClick={onSimpleView}>
          ← {tr('simpleView')}
        </button>
        <label className="topbar-language">
          <span>{tr('language')}</span>
          <select
            value={language}
            aria-label={tr('language')}
            onChange={(event) => onLanguage(event.target.value as Language)}
          >
            {LANGUAGES.map((item) => (
              <option key={item.code} value={item.code}>{item.native}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="icon-button theme-button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? tr('lightTheme') : tr('darkTheme')}
          title={theme === 'dark' ? tr('lightTheme') : tr('darkTheme')}
        >
          {theme === 'dark' ? <SunIcon width={17} height={17} /> : <MoonIcon width={17} height={17} />}
        </button>
        <button
          type="button"
          className="profile-chip"
          onClick={onOpenProfile}
          aria-label={tr('navProfile')}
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
          {showcase ? tr('back') : tr('about')}
        </button>
        <div className={`sync-badge ${synchronized ? '' : 'is-offline'}`} title={tr('earthEngineStatus')}>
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
