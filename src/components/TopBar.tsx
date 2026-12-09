import type { EeStatus, SelectedArea } from '../types';
import { centroid } from '../lib/geo';
import { FilterIcon, SearchIcon } from './Icons';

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
  selectedArea: SelectedArea | null;
  loading: boolean;
  onShowcase: () => void;
  showcase: boolean;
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
  selectedArea,
  loading,
  onShowcase,
  showcase,
}: Props) {
  const coords = selectedArea ? centroid(selectedArea.geometry) : [17.385, 78.4867];
  const synchronized = Boolean(status?.configured);
  const modeLabel = synchronized ? 'SYNCHRONIZED' : status ? 'SAMPLE DATA' : 'CONNECTING';
  return (
    <header className="topbar">
      <div className="brand">
        <strong>LANDY</strong>
        <span>Parcel land monitoring · prototype</span>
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
        <button type="button" className="text-button" onClick={onShowcase}>
          {showcase ? 'Back to dashboard' : 'Project'}
        </button>
        <div className={`sync-badge ${synchronized ? '' : 'is-offline'}`} title="Earth Engine connection status">
          <span className="sync-dot" />
          <span className="sync-text">
            <strong>{modeLabel}</strong>
            <small>
              {coords[0].toFixed(3)}°N, {coords[1].toFixed(3)}°E · {synchronized ? 'latest observation' : 'labelled sample fallback'}
            </small>
          </span>
        </div>
      </div>
    </header>
  );
}
