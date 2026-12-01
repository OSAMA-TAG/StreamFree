import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { sanitizeErrorMessage, routePathOnly, buildErrorReport, reportError, resetErrorReportBudget, MAX_REPORTS_PER_SESSION } from './errorReporting'

describe('error message sanitising', () => {
  it('removes URLs, including pasted links with query strings', () => {
    expect(sanitizeErrorMessage('failed to load https://www.youtube.com/watch?v=secret123 now')).toBe('failed to load [url] now')
  })

  it('removes email addresses', () => {
    expect(sanitizeErrorMessage('user someone@example.com denied')).toBe('user [email] denied')
  })

  it('strips control characters and caps length', () => {
    expect(sanitizeErrorMessage('a\u0000b\nc')).toBe('a b c')
    expect(sanitizeErrorMessage('x'.repeat(1000))).toHaveLength(300)
  })
})

describe('report construction', () => {
  it('sends the route path but not its query string', () => {
    expect(routePathOnly('/watch?url=https%3A%2F%2Fevil.example%2Fx')).toBe('/watch')
    expect(routePathOnly('')).toBe('/')
  })

  it('builds a report with no query data even when the error contains a link', () => {
    const report = buildErrorReport(new Error('boom at https://vimeo.com/123456789'), '/watch?url=x', '1.0.0', new Date(0))
    expect(report).toEqual({
      name: 'Error',
      message: 'boom at [url]',
      route: '/watch',
      release: '1.0.0',
      occurredAt: '1970-01-01T00:00:00.000Z',
    })
  })

  it('handles non-Error throwables', () => {
    expect(buildErrorReport('plain string', '/', 'dev').message).toBe('plain string')
  })
})

describe('reporting', () => {
  beforeEach(() => resetErrorReportBudget())
  afterEach(() => vi.restoreAllMocks())

  it('does not throw and sends nothing when no endpoint is configured', () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    expect(() => reportError(new Error('x'), '/')).not.toThrow()
    expect(fetchSpy).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('exports a per-session budget that bounds how many reports can be sent', () => {
    expect(MAX_REPORTS_PER_SESSION).toBeGreaterThan(0)
    expect(MAX_REPORTS_PER_SESSION).toBeLessThanOrEqual(20)
  })
})
