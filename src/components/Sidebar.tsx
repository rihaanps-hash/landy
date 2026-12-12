import type { SidebarView } from '../types';
import {
  AnalysisIcon,
  DashboardIcon,
  HistoryIcon,
  LayersIcon,
  NotebookIcon,
  ParcelIcon,
  ProfileIcon,
  ReportIcon,
  SettingsIcon,
  SproutIcon,
} from './Icons';

interface Props {
  active: SidebarView;
  onSelect: (view: SidebarView) => void;
}

const items: { view: SidebarView; label: string; Icon: typeof DashboardIcon }[] = [
  { view: 'dashboard', label: 'Dashboard', Icon: DashboardIcon },
  { view: 'profile', label: 'My profile', Icon: ProfileIcon },
  { view: 'parcels', label: 'My parcels', Icon: ParcelIcon },
  { view: 'layers', label: 'Layers', Icon: LayersIcon },
  { view: 'analysis', label: 'Analysis', Icon: AnalysisIcon },
  { view: 'notebook', label: 'Field notebook', Icon: NotebookIcon },
  { view: 'reports', label: 'Incident reports', Icon: ReportIcon },
  { view: 'restoration', label: 'Restoration', Icon: SproutIcon },
  { view: 'history', label: 'History', Icon: HistoryIcon },
  { view: 'settings', label: 'Settings', Icon: SettingsIcon },
];

export default function Sidebar({ active, onSelect }: Props) {
  return (
    <nav className="sidebar" aria-label="Workspace navigation">
      <ul>
        {items.map(({ view, label, Icon }) => (
          <li key={view}>
            <button
              type="button"
              className={`sidebar-button ${active === view ? 'is-active' : ''}`}
              aria-label={label}
              aria-current={active === view ? 'page' : undefined}
              title={label}
              onClick={() => onSelect(view)}
            >
              <Icon />
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
