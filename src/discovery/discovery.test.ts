import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { sanitizeSearchResult, sanitizeSearchResults, sanitizeThumbnail, interleave } from './validate'
import { parseProxyUrl } from './config'
import type { SearchResult } from './types'
import { recordSearchTerm, suggestSearchTerms } from '../personal/logic'
import { sanitizeSearchHistory, cleanSearchTerm } from '../personal/validators'

const YT_URL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
const VIMEO_URL = 'https://vimeo.com/123456789'

describe('result validation', () => {
  it('accepts a well-formed result and canonicalises its URL', () => {
    const result = sanitizeSearchResult({ provider: 'youtube', title: '  Song  ', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', channel: 'C', thumbnailUrl: 'https://i.ytimg.com/x.jpg' })
    expect(result).toMatchObject({ provider: 'youtube', title: 'Song', url: YT_URL, kind: 'video', thumbnailUrl: 'https://i.ytimg.com/x.jpg' })
  })

  it('rejects URLs the parser does not accept', () => {
    expect(sanitizeSearchResult({ provider: 'youtube', title: 'x', url: 'javascript:alert(1)' })).toBeNull()
    expect(sanitizeSearchResult({ provider: 'youtube', title: 'x', url: 'https://evil.example/watch?v=dQw4w9WgXcQ' })).toBeNull()
  })

  it('rejects results whose URL belongs to a different provider', () => {
    expect(sanitizeSearchResult({ provider: 'youtube', title: 'x', url: VIMEO_URL })).toBeNull()
  })

  it('rejects unknown providers and empty titles', () => {
    expect(sanitizeSearchResult({ provider: 'tiktok', title: 'x', url: YT_URL })).toBeNull()
    expect(sanitizeSearchResult({ provider: 'youtube', title: '   ', url: YT_URL })).toBeNull()
  })

  it('bounds title and channel length', () => {
    const result = sanitizeSearchResult({ provider: 'youtube', title: 'T'.repeat(500), channel: 'C'.repeat(500), url: YT_URL })
    expect(result!.title).toHaveLength(200)
    expect(result!.channel).toHaveLength(120)
  })

  it('only allows https thumbnails', () => {
    expect(sanitizeThumbnail('https://img.example/a.jpg')).toBe('https://img.example/a.jpg')
    expect(sanitizeThumbnail('http://img.example/a.jpg')).toBeNull()
    expect(sanitizeThumbnail('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull()
    expect(sanitizeThumbnail('not a url')).toBeNull()
  })

  it('ignores a malformed response body', () => {
    expect(sanitizeSearchResults(null)).toEqual([])
    expect(sanitizeSearchResults({ results: 'nope' })).toEqual([])
    expect(sanitizeSearchResults({ results: [null, 3, { provider: 'youtube', title: 'ok', url: YT_URL }] })).toHaveLength(1)
  })
})

describe('result ordering', () => {
  const r = (id: string): SearchResult => ({ provider: 'youtube', title: id, channel: '', thumbnailUrl: null, url: YT_URL, kind: 'video' })
  it('interleaves providers so one does not dominate', () => {
    expect(interleave([[r('a1'), r('a2')], [r('b1')], [r('c1'), r('c2')]]).map((x) => x.title)).toEqual(['a1', 'b1', 'c1', 'a2', 'c2'])
  })
})

describe('proxy URL configuration', () => {
  it('accepts https URLs and trims a trailing slash', () => {
    expect(parseProxyUrl('https://search.example.com/')).toBe('https://search.example.com')
  })

  it('allows http only for localhost development', () => {
    expect(parseProxyUrl('http://localhost:8787')).toBe('http://localhost:8787')
    expect(parseProxyUrl('http://search.example.com')).toBeNull()
  })

  it('rejects credentials, other schemes and garbage', () => {
    expect(parseProxyUrl('https://user:pass@search.example.com')).toBeNull()
    expect(parseProxyUrl('javascript:alert(1)')).toBeNull()
    expect(parseProxyUrl('not a url')).toBeNull()
    expect(parseProxyUrl(undefined)).toBeNull()
  })
})

describe('search client', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('VITE_SEARCH_PROXY_URL', 'https://proxy.example.com')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  async function loadClient() {
    return import('./client')
  }

  it('reports not-configured when no proxy URL is set', async () => {
    vi.stubEnv('VITE_SEARCH_PROXY_URL', '')
    vi.resetModules()
    const client = await loadClient()
    const outcome = await client.searchMedia('lofi', 'youtube')
    expect(outcome).toMatchObject({ ok: false, error: { code: 'not-configured' } })
  })

  it('sends only the query, provider and limit, with no credentials or referrer', async () => {
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ results: [] }), { status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)
    const client = await loadClient()
    client.clearDiscoveryCache()
    await client.searchMedia('lofi beats', 'youtube')
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('https://proxy.example.com/api/search?')
    expect(url).toContain('provider=youtube')
    expect(url).toContain('q=lofi+beats')
    expect(init.credentials).toBe('omit')
    expect(init.referrerPolicy).toBe('no-referrer')
    vi.unstubAllGlobals()
  })

  it('maps HTTP 429 to a rate-limit message', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 429 })))
    const client = await loadClient()
    client.clearDiscoveryCache()
    const outcome = await client.searchMedia('rate-test', 'vimeo')
    expect(outcome).toMatchObject({ ok: false, error: { code: 'rate-limited' } })
    vi.unstubAllGlobals()
  })

  it('merges all providers and reports which ones failed', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('provider=vimeo')) return new Response('', { status: 500 })
      if (url.includes('provider=dailymotion')) return new Response(JSON.stringify({ results: [] }), { status: 200 })
      if (url.includes('provider=twitch')) {
        return new Response(JSON.stringify({ results: [{ provider: 'twitch', title: 'twitch hit', url: 'https://www.twitch.tv/chan' }] }), { status: 200 })
      }
      return new Response(JSON.stringify({ results: [{ provider: 'youtube', title: 'youtube hit', url: YT_URL }] }), { status: 200 })
    }))
    const client = await loadClient()
    client.clearDiscoveryCache()
    const outcome = await client.searchMedia('mixed', 'all')
    expect(outcome.ok).toBe(true)
    if (outcome.ok) {
      expect(outcome.results.map((x) => x.provider).sort()).toEqual(['twitch', 'youtube'])
      expect(outcome.failed).toEqual(['vimeo'])
    }
    vi.unstubAllGlobals()
  })

  it('does not offer trending for providers without an official list', async () => {
    const client = await loadClient()
    const outcome = await client.fetchFeatured('vimeo')
    expect(outcome).toMatchObject({ ok: false, error: { code: 'unsupported' } })
  })

  it('ignores responses with oversized or non-JSON bodies', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>not json</html>', { status: 200 })))
    const client = await loadClient()
    client.clearDiscoveryCache()
    const outcome = await client.searchMedia('html-body', 'youtube')
    expect(outcome).toMatchObject({ ok: false, error: { code: 'bad-response' } })
    vi.unstubAllGlobals()
  })
})

describe('search history helpers', () => {
  it('moves a repeated term to the front, ignoring case', () => {
    expect(recordSearchTerm(['Jazz', 'lofi'], 'jazz')).toEqual(['jazz', 'lofi'])
  })

  it('ignores blank terms and strips control characters', () => {
    expect(recordSearchTerm(['a'], '   ')).toEqual(['a'])
    expect(recordSearchTerm([], 'hi\u0000there')).toEqual(['hi there'])
  })

  it('caps the history length', () => {
    let history: string[] = []
    for (let i = 0; i < 40; i++) history = recordSearchTerm(history, `term ${i}`)
    expect(history).toHaveLength(20)
    expect(history[0]).toBe('term 39')
  })

  it('suggests matching past searches without repeating an exact match', () => {
    expect(suggestSearchTerms(['lofi beats', 'jazz', 'lofi'], 'lo')).toEqual(['lofi beats', 'lofi'])
    expect(suggestSearchTerms(['lofi'], 'lofi')).toEqual([])
    expect(suggestSearchTerms(['a', 'b'], '')).toEqual(['a', 'b'])
  })

  it('cleans stored search history on load', () => {
    expect(cleanSearchTerm('  a\tb  ')).toBe('a b')
    expect(sanitizeSearchHistory(['x', 'X', '', 42, 'y'])).toEqual(['x', 'y'])
    expect(sanitizeSearchHistory('nope')).toEqual([])
  })
})
