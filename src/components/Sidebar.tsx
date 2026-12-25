import type { SidebarView } from '../types';
import { t, type FarmerText, type Language } from '../lib/i18n';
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
  language: Language;
  onSelect: (view: SidebarView) => void;
}

const items: { view: SidebarView; label: FarmerText; Icon: typeof DashboardIcon }[] = [
  { view: 'dashboard', label: 'navDashboard', Icon: DashboardIcon },
  { view: 'profile', label: 'navProfile', Icon: ProfileIcon },
  { view: 'parcels', label: 'navParcels', Icon: ParcelIcon },
  { view: 'layers', label: 'navLayers', Icon: LayersIcon },
  { view: 'analysis', label: 'navAnalysis', Icon: AnalysisIcon },
  { view: 'notebook', label: 'navNotebook', Icon: NotebookIcon },
  { view: 'reports', label: 'navReports', Icon: ReportIcon },
  { view: 'restoration', label: 'navRestoration', Icon: SproutIcon },
  { view: 'history', label: 'navHistory', Icon: HistoryIcon },
  { view: 'settings', label: 'navSettings', Icon: SettingsIcon },
];

export default function Sidebar({ active, language, onSelect }: Props) {
  return (
    <nav className="sidebar" aria-label={t(language, 'navAriaLabel')}>
      <ul>
        {items.map(({ view, label, Icon }) => {
          const text = t(language, label);
          return (
            <li key={view}>
              <button
                type="button"
                className={`sidebar-button ${active === view ? 'is-active' : ''}`}
                aria-label={text}
                aria-current={active === view ? 'page' : undefined}
                title={text}
                onClick={() => onSelect(view)}
              >
                <Icon />
                <span className="sidebar-label">{text}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
