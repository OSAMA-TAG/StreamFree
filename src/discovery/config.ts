/**
 * The search proxy is the only place provider credentials are used. The frontend knows
 * just its public URL. Unset means search is not configured.
 */

/** Accepts https URLs, plus http for localhost during development. Returns null for anything else. */
export function parseProxyUrl(raw: string | undefined | null): string | null {
  if (!raw) return null
  try {
    const url = new URL(raw)
    const localDev = url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
    if (url.protocol !== 'https:' && !localDev) return null
    if (url.username || url.password) return null
    return url.toString().replace(/\/+$/, '')
  } catch {
    return null
  }
}

export const DISCOVERY_PROXY_URL: string | null = parseProxyUrl(import.meta.env.VITE_SEARCH_PROXY_URL as string | undefined)
