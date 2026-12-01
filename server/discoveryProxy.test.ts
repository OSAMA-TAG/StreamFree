// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { createDiscoveryHandler } from './discoveryProxy.mjs'

const ORIGIN = 'http://localhost:5173'

function fakeRes() {
  const res = {
    statusCode: 0,
    headers: {} as Record<string, string>,
    body: '',
    writeHead(status: number, headers: Record<string, string>) {
      res.statusCode = status
      Object.assign(res.headers, headers)
    },
    end(body?: string) {
      res.body = body ?? ''
    },
  }
  return res
}

function request(path: string, opts: { method?: string; origin?: string | null; ip?: string } = {}) {
  const headers: Record<string, string> = {}
  if (opts.origin !== null) headers.origin = opts.origin ?? ORIGIN
  return { method: opts.method ?? 'GET', url: path, headers, socket: { remoteAddress: opts.ip ?? '10.0.0.1' } }
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const baseEnv = {
  ALLOWED_ORIGIN: ORIGIN,
  YOUTUBE_API_KEY: 'SECRET-YT-KEY',
  TWITCH_CLIENT_ID: 'tw-client',
  TWITCH_CLIENT_SECRET: 'tw-secret',
  VIMEO_ACCESS_TOKEN: 'vimeo-token',
}

function build(fetchImpl: ReturnType<typeof vi.fn>, env = baseEnv, now = () => 1_000_000) {
  return createDiscoveryHandler({ env, fetchImpl, now })
}

async function call(handler: ReturnType<typeof build>, path: string, opts?: Parameters<typeof request>[1]) {
  const res = fakeRes()
  await handler(request(path, opts), res)
  return { status: res.statusCode, headers: res.headers, body: res.body, json: () => JSON.parse(res.body || 'null') }
}

describe('request validation', () => {
  it('rejects methods other than GET and OPTIONS', async () => {
    const r = await call(build(vi.fn()), '/api/search?provider=youtube&q=a', { method: 'POST' })
    expect(r.status).toBe(405)
  })

  it('refuses requests from other origins', async () => {
    const r = await call(build(vi.fn()), '/api/search?provider=youtube&q=a', { origin: 'https://evil.example' })
    expect(r.status).toBe(403)
  })

  it('reflects only the allowed origin and never uses a wildcard', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ items: [] }))
    const r = await call(build(fetchImpl), '/api/search?provider=youtube&q=a')
    expect(r.headers['Access-Control-Allow-Origin']).toBe(ORIGIN)
    expect(Object.values(r.headers)).not.toContain('*')
  })

  it.each([
    ['unknown provider', '/api/search?provider=tiktok&q=a'],
    ['missing query', '/api/search?provider=youtube'],
    ['empty query', '/api/search?provider=youtube&q=%20%20'],
    ['overlong query', `/api/search?provider=youtube&q=${'a'.repeat(101)}`],
    ['control characters', '/api/search?provider=youtube&q=a%0Ab'],
    ['limit too high', '/api/search?provider=youtube&q=a&limit=99'],
    ['limit not a number', '/api/search?provider=youtube&q=a&limit=abc'],
    ['trending for vimeo', '/api/featured?provider=vimeo'],
    ['unknown route', '/api/other?provider=youtube'],
    ['invalid metadata ID', '/api/metadata?provider=youtube&id=../../evil&kind=video'],
    ['invalid Twitch metadata kind', '/api/metadata?provider=twitch&id=somechannel&kind=video'],
  ])('rejects %s', async (_label, path) => {
    const fetchImpl = vi.fn()
    const r = await call(build(fetchImpl), path)
    expect(r.status).toBeGreaterThanOrEqual(400)
    expect(r.status).toBeLessThan(500)
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})

describe('provider results', () => {
  it('resolves YouTube titles through the official oEmbed endpoint', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      expect(url).toContain('https://www.youtube.com/oembed?')
      expect(url).toContain('v%3DdQw4w9WgXcQ')
      return jsonResponse({ title: '  A video title  ', thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' })
    })
    const r = await call(build(fetchImpl), '/api/metadata?provider=youtube&id=dQw4w9WgXcQ&kind=video')
    expect(r.status).toBe(200)
    expect(r.json()).toEqual({
      title: 'A video title',
      thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    })
    expect(r.body).not.toContain('SECRET-YT-KEY')
  })

  it('drops insecure provider thumbnails from metadata', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ title: 'A video title', thumbnail_url: 'http://example.test/unsafe.jpg' }))
    const r = await call(build(fetchImpl), '/api/metadata?provider=youtube&id=dQw4w9WgXcQ&kind=video')
    expect(r.json()).toEqual({ title: 'A video title', thumbnailUrl: null })
  })

  it('resolves Twitch stream titles through its authenticated API', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes('id.twitch.tv')) return jsonResponse({ access_token: 'app-token', expires_in: 3600 })
      return jsonResponse({ data: [{ title: 'Live channel title', thumbnail_url: 'https://static-cdn.jtvnw.net/{width}x{height}.jpg' }] })
    })
    const r = await call(build(fetchImpl), '/api/metadata?provider=twitch&id=somechannel&kind=live')
    expect(r.status).toBe(200)
    expect(r.json()).toEqual({
      title: 'Live channel title',
      thumbnailUrl: 'https://static-cdn.jtvnw.net/640x360.jpg',
    })
  })

  it('builds canonical YouTube URLs from validated IDs and never returns the API key', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({
      items: [
        { id: { videoId: 'dQw4w9WgXcQ' }, snippet: { title: 'Hello', channelTitle: 'Chan', thumbnails: { medium: { url: 'https://i.ytimg.com/a.jpg' } }, liveBroadcastContent: 'none' } },
        { id: { videoId: '../../evil' }, snippet: { title: 'Bad id' } },
      ],
    }))
    const r = await call(build(fetchImpl), '/api/search?provider=youtube&q=lofi')
    expect(r.status).toBe(200)
    expect(r.body).not.toContain('SECRET-YT-KEY')
    const body = r.json()
    expect(body.results).toHaveLength(1)
    expect(body.results[0]).toMatchObject({
      provider: 'youtube',
      title: 'Hello',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      kind: 'video',
      thumbnailUrl: 'https://i.ytimg.com/a.jpg',
    })
    expect(String(fetchImpl.mock.calls[0][0])).toContain('key=SECRET-YT-KEY')
  })

  it('marks live YouTube broadcasts as live', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({
      items: [{ id: { videoId: 'dQw4w9WgXcQ' }, snippet: { title: 'On air', liveBroadcastContent: 'live' } }],
    }))
    const r = await call(build(fetchImpl), '/api/search?provider=youtube&q=news')
    expect(r.json().results[0].kind).toBe('live')
  })

  it('drops non-https thumbnails rather than passing them through', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({
      items: [{ id: { videoId: 'dQw4w9WgXcQ' }, snippet: { title: 'T', thumbnails: { medium: { url: 'http://insecure.example/a.jpg' } } } }],
    }))
    const r = await call(build(fetchImpl), '/api/search?provider=youtube&q=a')
    expect(r.json().results[0].thumbnailUrl).toBeNull()
  })

  it('reports a missing credential as unavailable without contacting anyone', async () => {
    const fetchImpl = vi.fn()
    const r = await call(build(fetchImpl, { ...baseEnv, VIMEO_ACCESS_TOKEN: '' }), '/api/search?provider=vimeo&q=a')
    expect(r.status).toBe(503)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('hides upstream failure details behind a generic message', async () => {
    const fetchImpl = vi.fn(async () => new Response('internal stack trace with secret-detail', { status: 500 }))
    const r = await call(build(fetchImpl), '/api/search?provider=youtube&q=a')
    expect(r.status).toBe(502)
    expect(r.body).not.toContain('secret-detail')
  })

  it('reports quota or auth failures as temporarily unavailable', async () => {
    const fetchImpl = vi.fn(async () => new Response('quota', { status: 403 }))
    const r = await call(build(fetchImpl), '/api/search?provider=youtube&q=a')
    expect(r.status).toBe(503)
  })

  it('fetches a Twitch app token once and reuses it', async () => {
    let now = 1_000_000
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes('id.twitch.tv')) return jsonResponse({ access_token: 'app-token', expires_in: 3600 })
      return jsonResponse({ data: [{ broadcaster_login: 'somechannel', display_name: 'Some', title: 'Hi', is_live: true, thumbnail_url: '' }] })
    })
    const handler = build(fetchImpl, baseEnv, () => now)
    await call(handler, '/api/search?provider=twitch&q=first')
    now += 1000
    await call(handler, '/api/search?provider=twitch&q=second')
    const tokenCalls = fetchImpl.mock.calls.filter(([url]) => String(url).includes('id.twitch.tv'))
    expect(tokenCalls).toHaveLength(1)
  })

  it('serves Twitch trending from the streams endpoint', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes('id.twitch.tv')) return jsonResponse({ access_token: 't', expires_in: 3600 })
      return jsonResponse({ data: [{ user_login: 'Streamer_1', user_name: 'Streamer', title: 'Live now', thumbnail_url: 'https://static.twitch.tv/{width}x{height}.jpg' }] })
    })
    const r = await call(build(fetchImpl), '/api/featured?provider=twitch')
    const first = r.json().results[0]
    expect(first.url).toBe('https://www.twitch.tv/streamer_1')
    expect(first.thumbnailUrl).toBe('https://static.twitch.tv/640x360.jpg')
    expect(first.kind).toBe('live')
  })
})

describe('protection', () => {
  it('rate limits a client after its window allowance', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ items: [] }))
    const handler = build(fetchImpl)
    let last = 0
    for (let i = 0; i < 31; i++) {
      last = (await call(handler, `/api/search?provider=youtube&q=q${i}`, { ip: '203.0.113.9' })).status
    }
    expect(last).toBe(429)
  })

  it('serves a repeated request from cache without contacting the provider', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ items: [] }))
    const handler = build(fetchImpl)
    await call(handler, '/api/search?provider=youtube&q=Same')
    await call(handler, '/api/search?provider=youtube&q=same')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})

describe('bounded client tracking', () => {
  it('prunes stale clients so the rate table stays small', async () => {
    let time = 1_000_000
    const fetchImpl = vi.fn(async () => jsonResponse({ items: [] }))
    const handler = createDiscoveryHandler({ env: baseEnv, fetchImpl, now: () => time, rateTableMax: 5 })
    for (let i = 0; i < 50; i++) {
      time += 120_000 // each earlier client falls outside the rate window by the next request
      await call(handler, `/api/search?provider=youtube&q=c${i}`, { ip: `198.51.100.${i}` })
    }
    expect(handler.stats().trackedClients).toBeLessThanOrEqual(6)
  })
})

describe('platform health check', () => {
  it('answers /healthz without an origin header or credentials', async () => {
    const fetchImpl = vi.fn()
    const r = await call(build(fetchImpl), '/healthz', { origin: null })
    expect(r.status).toBe(200)
    expect(r.json()).toEqual({ status: 'ok' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
