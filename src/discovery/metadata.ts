import { DISCOVERY_PROXY_URL } from './config'
import { sanitizeThumbnail } from './validate'
import type { ParsedMedia } from '../types/media'

const TIMEOUT_MS = 8_000
const CACHE_TTL_MS = 5 * 60_000
const CACHE_MAX_ENTRIES = 100
const MAX_RESPONSE_CHARS = 8_000

export interface MediaMetadata {
  title: string
  thumbnailUrl: string | null
}

export type MetadataOutcome =
  | { ok: true; metadata: MediaMetadata }
  | { ok: false; error: string }

const cache = new Map<string, { at: number; metadata: MediaMetadata }>()

export function clearMediaMetadataCache(): void {
  cache.clear()
}

/** Resolves public title and thumbnail metadata through the configured provider proxy. */
export async function fetchMediaMetadata(media: ParsedMedia): Promise<MetadataOutcome> {
  if (!DISCOVERY_PROXY_URL) {
    return { ok: false, error: 'Video-title lookup is not configured for this copy of StreamFree.' }
  }

  const cached = cache.get(media.canonicalUrl)
  if (cached && Date.now() - cached.at <= CACHE_TTL_MS) {
    return { ok: true, metadata: cached.metadata }
  }
  if (cached) cache.delete(media.canonicalUrl)

  const params = new URLSearchParams({
    provider: media.provider,
    id: media.mediaId,
    kind: media.kind,
  })
  const controller = new AbortController()
  const timer = globalThis.setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const response = await fetch(`${DISCOVERY_PROXY_URL}/api/metadata?${params}`, {
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) return { ok: false, error: 'The provider could not return a title for this video.' }

    const text = await response.text()
    if (text.length > MAX_RESPONSE_CHARS) return { ok: false, error: 'The title response was too large to read.' }

    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      return { ok: false, error: 'The title response could not be read.' }
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return { ok: false, error: 'The title response was invalid.' }
    }

    const source = body as Record<string, unknown>
    const title = typeof source.title === 'string'
      ? source.title.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200)
      : ''
    if (!title) return { ok: false, error: 'The provider did not return a video title.' }

    const metadata = { title, thumbnailUrl: sanitizeThumbnail(source.thumbnailUrl) }
    if (cache.size >= CACHE_MAX_ENTRIES) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) cache.delete(oldest)
    }
    cache.set(media.canonicalUrl, { at: Date.now(), metadata })
    return { ok: true, metadata }
  } catch (error) {
    const message = error instanceof DOMException && error.name === 'AbortError'
      ? 'The title lookup took too long.'
      : 'Could not reach the title metadata service.'
    return { ok: false, error: message }
  } finally {
    globalThis.clearTimeout(timer)
  }
}
