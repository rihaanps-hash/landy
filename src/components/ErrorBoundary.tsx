import { Component, type ErrorInfo, type ReactNode } from 'react';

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
    return (
      <div className="app-crash" role="alert">
        <div className="app-crash-card">
          <span className="eyebrow">LANDY could not start</span>
          <h1>The workspace hit an unexpected error.</h1>
          <p>
            Reload the page first. If it keeps happening, clear the saved profile and appearance
            settings below — they live only in this browser.
          </p>
          <pre>{this.state.error.message || 'Unknown error'}</pre>
          <div className="app-crash-actions">
            <button type="button" className="primary-button" onClick={this.reload}>
              Reload page
            </button>
            <button type="button" className="secondary-button" onClick={this.resetPreferences}>
              Reset saved preferences
            </button>
          </div>
        </div>
      </div>
    );
  }
}
