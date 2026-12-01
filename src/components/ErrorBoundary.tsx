import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, Home, RefreshCw } from 'lucide-react'
import { reportError } from '../lib/errorReporting'

interface Props { children: ReactNode }
interface State { failed: boolean }

/**
 * Catches render errors so one broken page shows a recovery screen instead of a blank app.
 * Recovery uses plain links and a reload, so it does not depend on the router or stores that may have failed.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: unknown, _info: ErrorInfo) {
    reportError(error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="app-error" role="alert">
        <div className="app-error-card">
          <div className="empty-icon"><AlertTriangle size={22} /></div>
          <h1>Something went wrong</h1>
          <p>The page could not be displayed. Your saved data on this device has not been changed.</p>
          <div className="app-error-actions">
            <button type="button" className="primary-link button-reset" onClick={() => window.location.reload()}>
              <RefreshCw size={14} /> Reload
            </button>
            <a className="outline-button" href="/"><Home size={14} /> Go to Discover</a>
          </div>
        </div>
      </div>
    )
  }
}
