import { parseMediaUrl } from '../lib/parseMediaUrl'
import { DISCOVERY_PROVIDERS, type DiscoveryProvider, type SearchResult } from './types'

/**
 * Everything coming back from the search proxy is untrusted input.
 * Each result must have a supported provider, a URL the URL parser accepts for that same
 * provider, a safe thumbnail, and a bounded title. Anything else is dropped.
 */

const MAX_RESULTS = 50
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function isDiscoveryProvider(value: unknown): value is DiscoveryProvider {
  return typeof value === 'string' && (DISCOVERY_PROVIDERS as readonly string[]).includes(value)
}

/** Only https thumbnails are shown. Anything else (including http and data URLs) is ignored. */
export function sanitizeThumbnail(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 500) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

export function sanitizeSearchResult(raw: unknown): SearchResult | null {
  if (!isRecord(raw)) return null
  if (!isDiscoveryProvider(raw.provider)) return null
  const parsed = typeof raw.url === 'string' ? parseMediaUrl(raw.url) : null
  if (!parsed || parsed.provider !== raw.provider) return null
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 200) : ''
  if (!title) return null
  const channel = typeof raw.channel === 'string' ? raw.channel.trim().slice(0, 120) : ''
  return {
    provider: raw.provider,
    title,
    channel,
    thumbnailUrl: sanitizeThumbnail(raw.thumbnailUrl),
    url: parsed.canonicalUrl,
    kind: parsed.kind,
  }
}

/** Validates a proxy response body of the form { results: [...] }. */
export function sanitizeSearchResults(body: unknown): SearchResult[] {
  if (!isRecord(body) || !Array.isArray(body.results)) return []
  const out: SearchResult[] = []
  for (const entry of body.results) {
    const result = sanitizeSearchResult(entry)
    if (result) out.push(result)
    if (out.length >= MAX_RESULTS) break
  }
  return out
}

/** Interleaves result lists so no single provider dominates the combined view. */
export function interleave(lists: SearchResult[][]): SearchResult[] {
  const out: SearchResult[] = []
  const longest = Math.max(0, ...lists.map((list) => list.length))
  for (let i = 0; i < longest; i++) {
    for (const list of lists) {
      if (i < list.length) out.push(list[i])
    }
  }
  return out
}
