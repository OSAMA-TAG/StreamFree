import { parseProxyUrl } from '../discovery/config'

/**
 * Error reporting that never sends personal data.
 *  - Messages are stripped of URLs, email addresses and control characters, then length-capped.
 *  - Only the route's path is sent. Query strings (which can hold pasted links or searches) are not.
 *  - Reporting is off unless VITE_ERROR_REPORT_URL is set to an https endpoint you control.
 *  - At most MAX_REPORTS_PER_SESSION are sent, so a loop cannot flood the endpoint.
 */

export const MAX_REPORTS_PER_SESSION = 10
const MESSAGE_MAX = 300

export interface ErrorReport {
  name: string
  message: string
  route: string
  release: string
  occurredAt: string
}

export function sanitizeErrorMessage(message: string): string {
  return message
    .replace(/https?:\/\/\S+/gi, '[url]')
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MESSAGE_MAX)
}

/** Path only: query strings and hashes are removed, because they can contain links or searches. */
export function routePathOnly(pathname: string): string {
  return pathname.split(/[?#]/)[0].slice(0, 200) || '/'
}

export function buildErrorReport(error: unknown, pathname: string, release: string, now: Date = new Date()): ErrorReport {
  const err = error instanceof Error ? error : null
  return {
    name: sanitizeErrorMessage(err?.name ?? 'Error').slice(0, 60) || 'Error',
    message: sanitizeErrorMessage(err?.message ?? String(error ?? 'Unknown error')),
    route: routePathOnly(pathname),
    release,
    occurredAt: now.toISOString(),
  }
}

const REPORT_URL: string | null = parseProxyUrl(import.meta.env.VITE_ERROR_REPORT_URL as string | undefined)
const RELEASE = (import.meta.env.VITE_APP_RELEASE as string | undefined) ?? 'dev'
let sent = 0

/** Test seam: resets the per-session budget. */
export function resetErrorReportBudget(): void {
  sent = 0
}

export function reportError(error: unknown, pathname: string = window.location.pathname): void {
  const report = buildErrorReport(error, pathname, RELEASE)
  if (import.meta.env.DEV) console.error('[StreamFree]', report.name, report.message)
  if (!REPORT_URL || sent >= MAX_REPORTS_PER_SESSION) return
  sent += 1
  try {
    void fetch(REPORT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
    }).catch(() => {})
  } catch {
    // Reporting must never throw into the app.
  }
}

/** Captures uncaught errors and unhandled promise rejections. Returns a cleanup function. */
export function installGlobalErrorHandlers(): () => void {
  const onError = (event: ErrorEvent) => reportError(event.error ?? event.message)
  const onRejection = (event: PromiseRejectionEvent) => {
    // Aborted requests are expected when the user navigates away, so they are not reported.
    if (event.reason instanceof DOMException && event.reason.name === 'AbortError') return
    reportError(event.reason)
  }
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)
  return () => {
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onRejection)
  }
}
