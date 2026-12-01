import { DISCOVERY_PROXY_URL } from './config'
import { interleave, sanitizeSearchResults } from './validate'
import type { SearchResult } from './types'
import { DISCOVERY_PROVIDERS, FEATURED_PROVIDERS, type DiscoveryError, type DiscoveryOutcome, type DiscoveryProvider, type ProviderFilter } from './types'

/**
 * Client for the search proxy. Sends only the query, provider and limit. No cookies,
 * no referrer and no personal data. Responses are cached briefly to limit API quota use.
 */

const TIMEOUT_MS = 10_000
const CACHE_TTL_MS = 5 * 60 * 1000
const CACHE_MAX_ENTRIES = 100
const MAX_RESPONSE_CHARS = 500_000
const PER_PROVIDER_LIMIT = 12

interface CacheEntry { at: number; outcome: DiscoveryOutcome }
const cache = new Map<string, CacheEntry>()

export function clearDiscoveryCache(): void {
  cache.clear()
}

function fail(code: DiscoveryError['code'], message: string): DiscoveryOutcome {
  return { ok: false, error: { code, message } }
}

function cached(key: string, now: number): DiscoveryOutcome | null {
  const entry = cache.get(key)
  if (!entry) return null
  if (now - entry.at > CACHE_TTL_MS) {
    cache.delete(key)
    return null
  }
  return entry.outcome
}

function remember(key: string, outcome: DiscoveryOutcome, now: number): void {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  cache.set(key, { at: now, outcome })
}

async function request(
  path: '/api/search' | '/api/featured',
  params: Record<string, string>,
  signal: AbortSignal | undefined,
): Promise<DiscoveryOutcome> {
  if (!DISCOVERY_PROXY_URL) {
    return fail('not-configured', 'Search is not set up for this copy of StreamFree yet.')
  }
  const query = new URLSearchParams(params).toString()
  const cacheKey = `${path}?${query}`
  const hit = cached(cacheKey, Date.now())
  if (hit) return hit

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS)
  const onCallerAbort = () => controller.abort()
  signal?.addEventListener('abort', onCallerAbort)

  try {
    const response = await fetch(`${DISCOVERY_PROXY_URL}${path}?${query}`, {
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (response.status === 429) return fail('rate-limited', 'Too many searches. Please wait a moment and try again.')
    if (!response.ok) return fail('upstream', 'Search is temporarily unavailable. Please try again later.')

    const text = await response.text()
    if (text.length > MAX_RESPONSE_CHARS) return fail('bad-response', 'The search response was too large.')
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      return fail('bad-response', 'The search response could not be read.')
    }
    const outcome: DiscoveryOutcome = { ok: true, results: sanitizeSearchResults(body), failed: [] }
    remember(cacheKey, outcome, Date.now())
    return outcome
  } catch (error) {
    if (signal?.aborted) return fail('aborted', '')
    if (error instanceof DOMException && error.name === 'AbortError') {
      return fail('network', 'The search took too long. Check your connection and try again.')
    }
    return fail('network', 'Could not reach search. Check your connection and try again.')
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', onCallerAbort)
  }
}

/** Searches one provider, or all of them in parallel and merges the results. */
export async function searchMedia(query: string, provider: ProviderFilter, signal?: AbortSignal): Promise<DiscoveryOutcome> {
  const q = query.trim()
  if (!q) return fail('unsupported', 'Enter something to search for.')
  if (provider !== 'all') {
    return request('/api/search', { provider, q, limit: String(PER_PROVIDER_LIMIT) }, signal)
  }
  const outcomes = await Promise.all(
    DISCOVERY_PROVIDERS.map((id) => request('/api/search', { provider: id, q, limit: String(PER_PROVIDER_LIMIT) }, signal)),
  )
  return mergeOutcomes(outcomes, DISCOVERY_PROVIDERS)
}

/** Trending or featured items. Only available for providers with an official featured list. */
export async function fetchFeatured(provider: ProviderFilter, signal?: AbortSignal): Promise<DiscoveryOutcome> {
  const targets: readonly DiscoveryProvider[] = provider === 'all'
    ? FEATURED_PROVIDERS
    : FEATURED_PROVIDERS.includes(provider) ? [provider] : []
  if (targets.length === 0) {
    return fail('unsupported', 'Trending is not available for this provider. Try YouTube or Twitch.')
  }
  const outcomes = await Promise.all(
    targets.map((id) => request('/api/featured', { provider: id, limit: String(PER_PROVIDER_LIMIT) }, signal)),
  )
  return mergeOutcomes(outcomes, targets)
}

function mergeOutcomes(outcomes: DiscoveryOutcome[], providers: readonly DiscoveryProvider[]): DiscoveryOutcome {
  const lists: SearchResult[][] = []
  const failed: DiscoveryProvider[] = []
  let firstError: DiscoveryError | null = null
  outcomes.forEach((outcome, index) => {
    if (outcome.ok) lists.push(outcome.results)
    else {
      failed.push(providers[index])
      firstError ??= outcome.error
    }
  })
  if (lists.length === 0) {
    const error = firstError ?? { code: 'upstream' as const, message: 'Search is temporarily unavailable.' }
    return { ok: false, error }
  }
  return { ok: true, results: interleave(lists), failed }
}
