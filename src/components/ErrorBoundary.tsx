import { Component, type ErrorInfo, type ReactNode } from 'react';
import { detectLanguage, t } from '../lib/i18n';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('LANDY render error', error, info);
  }

  private reload = (): void => {
    window.location.reload();
  };

  private resetPreferences = (): void => {
    try {
      window.localStorage.removeItem('landy.profile.v1');
      window.localStorage.removeItem('landy.preferences.v1');
    } catch {
      // Storage may be unavailable; reloading is still worthwhile.
    }
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    const lang = detectLanguage();
    return (
      <div className="app-crash" role="alert">
        <div className="app-crash-card">
          <span className="eyebrow">{t(lang, 'crashEyebrow')}</span>
          <h1>{t(lang, 'crashHeading')}</h1>
          <p>{t(lang, 'crashHelp')}</p>
          <pre>{this.state.error.message || t(lang, 'unknownError')}</pre>
          <div className="app-crash-actions">
            <button type="button" className="primary-button" onClick={this.reload}>
              {t(lang, 'reloadPage')}
            </button>
            <button type="button" className="secondary-button" onClick={this.resetPreferences}>
              {t(lang, 'resetSavedSettings')}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
