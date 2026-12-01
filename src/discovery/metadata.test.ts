import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseMediaUrl } from '../lib/parseMediaUrl'

describe('media metadata client', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('VITE_SEARCH_PROXY_URL', 'https://proxy.example.com')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('requests metadata by validated provider ID and sanitizes the response', async () => {
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({
      title: '  Video\u0000 title  ',
      thumbnailUrl: 'https://i.ytimg.com/video.jpg',
    }), { status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)
    const client = await import('./metadata')
    const media = parseMediaUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')!

    const outcome = await client.fetchMediaMetadata(media)

    expect(outcome).toEqual({
      ok: true,
      metadata: { title: 'Video title', thumbnailUrl: 'https://i.ytimg.com/video.jpg' },
    })
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('/api/metadata?')
    expect(url).toContain('provider=youtube')
    expect(url).toContain('id=dQw4w9WgXcQ')
    expect(url).not.toContain('canonicalUrl')
    expect(init.credentials).toBe('omit')
    expect(init.referrerPolicy).toBe('no-referrer')
  })

  it('rejects unsafe thumbnail URLs but keeps the title', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      title: 'Video title',
      thumbnailUrl: 'javascript:alert(1)',
    }), { status: 200 })))
    const client = await import('./metadata')
    const media = parseMediaUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')!

    expect(await client.fetchMediaMetadata(media)).toEqual({
      ok: true,
      metadata: { title: 'Video title', thumbnailUrl: null },
    })
  })

  it('reports an unavailable metadata proxy', async () => {
    vi.stubEnv('VITE_SEARCH_PROXY_URL', '')
    vi.resetModules()
    const client = await import('./metadata')
    const media = parseMediaUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')!

    expect(await client.fetchMediaMetadata(media)).toMatchObject({ ok: false })
  })
})
