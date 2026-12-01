/**
 * StreamFree search proxy.
 *
 * Provider credentials live only here, never in the browser. The proxy:
 *  - accepts GET /api/search, /api/featured and /api/metadata only,
 *  - allows a single configured origin (never "*"),
 *  - validates every parameter and rejects anything unexpected,
 *  - rate limits each client address,
 *  - caches responses briefly to protect API quotas,
 *  - builds result URLs from validated IDs only, and
 *  - returns normalised results. Upstream bodies and keys are never forwarded.
 *
 * Run:  ALLOWED_ORIGIN=http://localhost:5173 YOUTUBE_API_KEY=... node server/discoveryProxy.mjs
 * Upstream calls are made with the provider's documented endpoints. Verify them against
 * current provider documentation before production use.
 */
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'

export const PROVIDERS = ['youtube', 'twitch', 'vimeo', 'dailymotion']
export const FEATURED_PROVIDERS = ['youtube', 'twitch']

const QUERY_MAX = 100
const LIMIT_DEFAULT = 12
const LIMIT_MAX = 20
const RATE_WINDOW_MS = 60_000
const RATE_MAX = 30
const CACHE_TTL_MS = 5 * 60_000
const CACHE_MAX_ENTRIES = 300
const UPSTREAM_TIMEOUT_MS = 8_000
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g
/** Upper bound on tracked client addresses. Stale clients are pruned when this is reached. */
const RATE_TABLE_MAX = 10_000

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/
const TWITCH_LOGIN = /^[A-Za-z0-9_]{1,25}$/
const TWITCH_CLIP_ID = /^[A-Za-z0-9_-]{2,100}$/
const TWITCH_VIDEO_ID = /^\d{1,20}$/
const VIMEO_ID = /^\d{5,15}$/
const DAILYMOTION_ID = /^x[A-Za-z0-9]{5,}$/

/** An error that is safe to show to the client. */
export class ProxyError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** Validates the request URL. Returns a normalised request or a 4xx error. */
export function parseRequest(url) {
  let mode
  if (url.pathname === '/api/search') mode = 'search'
  else if (url.pathname === '/api/featured') mode = 'featured'
  else if (url.pathname === '/api/metadata') mode = 'metadata'
  else return { ok: false, status: 404, message: 'Not found.' }

  const provider = url.searchParams.get('provider') ?? ''
  if (!PROVIDERS.includes(provider)) return { ok: false, status: 400, message: 'Unknown provider.' }

  if (mode === 'metadata') {
    const id = url.searchParams.get('id') ?? ''
    const kind = url.searchParams.get('kind') ?? ''
    const validKind = ['youtube', 'vimeo', 'dailymotion'].includes(provider)
      ? ['video', 'live', 'short', 'clip', 'unknown'].includes(kind)
      : ['live', 'video', 'clip'].includes(kind)
    const validId = provider === 'youtube' ? YOUTUBE_ID.test(id)
      : provider === 'vimeo' ? VIMEO_ID.test(id)
        : provider === 'dailymotion' ? DAILYMOTION_ID.test(id)
          : kind === 'live' ? TWITCH_LOGIN.test(id)
            : kind === 'video' ? TWITCH_VIDEO_ID.test(id)
              : TWITCH_CLIP_ID.test(id)
    if (!validKind || !validId) return { ok: false, status: 400, message: 'Invalid media reference.' }
    return { ok: true, mode, provider, id, kind, q: '', limit: 1 }
  }

  if (mode === 'featured' && !FEATURED_PROVIDERS.includes(provider)) {
    return { ok: false, status: 400, message: 'Trending is not available for this provider.' }
  }

  let q = ''
  if (mode === 'search') {
    q = (url.searchParams.get('q') ?? '').trim()
    if (q.length < 1 || q.length > QUERY_MAX) return { ok: false, status: 400, message: `Search must be 1–${QUERY_MAX} characters.` }
    if (CONTROL_CHARS.test(q)) return { ok: false, status: 400, message: 'Search contains invalid characters.' }
    CONTROL_CHARS.lastIndex = 0
  }

  const limitRaw = url.searchParams.get('limit')
  const limit = limitRaw === null ? LIMIT_DEFAULT : Number(limitRaw)
  if (!Number.isInteger(limit) || limit < 1 || limit > LIMIT_MAX) {
    return { ok: false, status: 400, message: `Limit must be a whole number from 1 to ${LIMIT_MAX}.` }
  }

  return { ok: true, mode, provider, q, limit }
}

const clean = (value, max) => (typeof value === 'string' ? value.replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')

function httpsOrNull(value) {
  if (typeof value !== 'string' || value.length > 500) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

/** Builds one normalised result, or null when the upstream item is missing required fields. */
function result(provider, { title, channel, thumbnailUrl, url, kind }) {
  const cleanTitle = clean(title, 200)
  if (!cleanTitle || !url) return null
  return { provider, title: cleanTitle, channel: clean(channel, 120), thumbnailUrl: httpsOrNull(thumbnailUrl), url, kind }
}

export function createDiscoveryHandler(options = {}) {
  const env = options.env ?? {}
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const now = options.now ?? (() => Date.now())
  const allowedOrigin = options.allowedOrigin ?? env.ALLOWED_ORIGIN ?? ''
  const youtubeRegion = env.YOUTUBE_REGION ?? 'US'
  const rateTableMax = options.rateTableMax ?? RATE_TABLE_MAX

  const cache = new Map()
  const hitLog = new Map()
  const twitchToken = { value: null, expiresAt: 0 }

  function unconfigured(provider) {
    return new ProxyError(503, `Search for ${provider} is not configured on this server.`)
  }

  async function upstreamFetch(url, init = {}) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)
    try {
      const response = await fetchImpl(url, { ...init, signal: controller.signal, redirect: 'error' })
      // Quota and auth failures are reported as "temporarily unavailable" so no upstream detail leaks.
      if (response.status === 401 || response.status === 403 || response.status === 429) {
        throw new ProxyError(503, 'Search is temporarily unavailable. Please try again later.')
      }
      if (!response.ok) throw new ProxyError(502, 'Search is temporarily unavailable. Please try again later.')
      return await response.json()
    } catch (error) {
      if (error instanceof ProxyError) throw error
      throw new ProxyError(502, 'Search is temporarily unavailable. Please try again later.')
    } finally {
      clearTimeout(timer)
    }
  }

  async function youtube(mode, q, limit) {
    const key = env.YOUTUBE_API_KEY
    if (!key) throw unconfigured('YouTube')
    const params = new URLSearchParams({ part: 'snippet', maxResults: String(limit), key })
    let endpoint
    if (mode === 'search') {
      params.set('type', 'video')
      params.set('q', q)
      endpoint = 'https://www.googleapis.com/youtube/v3/search'
    } else {
      params.set('chart', 'mostPopular')
      params.set('regionCode', youtubeRegion)
      endpoint = 'https://www.googleapis.com/youtube/v3/videos'
    }
    const body = await upstreamFetch(`${endpoint}?${params}`)
    const items = Array.isArray(body?.items) ? body.items : []
    return items.map((item) => {
      const id = mode === 'search' ? item?.id?.videoId : item?.id
      if (typeof id !== 'string' || !YOUTUBE_ID.test(id)) return null
      const snippet = item?.snippet ?? {}
      const live = snippet.liveBroadcastContent === 'live'
      return result('youtube', {
        title: snippet.title,
        channel: snippet.channelTitle,
        thumbnailUrl: snippet.thumbnails?.medium?.url ?? snippet.thumbnails?.default?.url,
        url: `https://www.youtube.com/watch?v=${id}`,
        kind: live ? 'live' : 'video',
      })
    }).filter(Boolean)
  }

  async function getTwitchToken() {
    if (twitchToken.value && now() < twitchToken.expiresAt) return twitchToken.value
    const clientId = env.TWITCH_CLIENT_ID
    const secret = env.TWITCH_CLIENT_SECRET
    if (!clientId || !secret) throw unconfigured('Twitch')
    const body = await upstreamFetch('https://id.twitch.tv/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: secret, grant_type: 'client_credentials' }),
    })
    if (typeof body?.access_token !== 'string') throw new ProxyError(502, 'Search is temporarily unavailable. Please try again later.')
    const lifetimeSeconds = Number.isFinite(body.expires_in) ? body.expires_in : 3600
    twitchToken.value = body.access_token
    twitchToken.expiresAt = now() + Math.max(60, lifetimeSeconds - 60) * 1000
    return twitchToken.value
  }

  async function twitch(mode, q, limit) {
    const token = await getTwitchToken()
    const headers = { 'Client-Id': env.TWITCH_CLIENT_ID, Authorization: `Bearer ${token}` }
    const path = mode === 'search'
      ? `search/channels?${new URLSearchParams({ query: q, first: String(limit) })}`
      : `streams?${new URLSearchParams({ first: String(limit) })}`
    const body = await upstreamFetch(`https://api.twitch.tv/helix/${path}`, { headers })
    const items = Array.isArray(body?.data) ? body.data : []
    return items.map((item) => {
      const login = item?.broadcaster_login ?? item?.user_login
      if (typeof login !== 'string' || !TWITCH_LOGIN.test(login)) return null
      const isSearch = mode === 'search'
      return result('twitch', {
        title: isSearch ? item.display_name : item.title,
        channel: isSearch ? item.title : item.user_name,
        thumbnailUrl: (item.thumbnail_url ?? '').replace('{width}', '640').replace('{height}', '360'),
        url: `https://www.twitch.tv/${login.toLowerCase()}`,
        kind: 'live',
      })
    }).filter(Boolean)
  }

  async function vimeo(q, limit) {
    const token = env.VIMEO_ACCESS_TOKEN
    if (!token) throw unconfigured('Vimeo')
    const body = await upstreamFetch(`https://api.vimeo.com/videos?${new URLSearchParams({ query: q, per_page: String(limit) })}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.vimeo.*+json;version=3.4' },
    })
    const items = Array.isArray(body?.data) ? body.data : []
    return items.map((item) => {
      const id = typeof item?.uri === 'string' ? item.uri.match(/\/videos\/(\d+)$/)?.[1] : undefined
      if (!id || !VIMEO_ID.test(id)) return null
      const sizes = Array.isArray(item.pictures?.sizes) ? item.pictures.sizes : []
      const largest = sizes.reduce((best, size) => ((size?.width ?? 0) > (best?.width ?? 0) ? size : best), undefined)
      return result('vimeo', {
        title: item.name,
        channel: item.user?.name,
        thumbnailUrl: largest?.link,
        url: `https://vimeo.com/${id}`,
        kind: 'video',
      })
    }).filter(Boolean)
  }

  async function dailymotion(q, limit) {
    // Dailymotion's public video listing; field names should be checked against its current API reference.
    const body = await upstreamFetch(`https://api.dailymotion.com/videos?${new URLSearchParams({ search: q, limit: String(limit), fields: 'id,title,channel,thumbnail_url' })}`)
    const items = Array.isArray(body?.list) ? body.list : []
    return items.map((item) => {
      if (typeof item?.id !== 'string' || !DAILYMOTION_ID.test(item.id)) return null
      return result('dailymotion', {
        title: item.title,
        channel: item.channel,
        thumbnailUrl: item.thumbnail_url,
        url: `https://www.dailymotion.com/video/${item.id}`,
        kind: 'video',
      })
    }).filter(Boolean)
  }

  async function fetchResults(req) {
    switch (req.provider) {
      case 'youtube': return youtube(req.mode, req.q, req.limit)
      case 'twitch': return twitch(req.mode, req.q, req.limit)
      case 'vimeo': return vimeo(req.q, req.limit)
      case 'dailymotion': return dailymotion(req.q, req.limit)
      default: throw new ProxyError(400, 'Unknown provider.')
    }
  }

  async function fetchMetadata(req) {
    let body
    if (req.provider === 'youtube') {
      const url = new URL('https://www.youtube.com/oembed')
      url.searchParams.set('url', `https://www.youtube.com/watch?v=${req.id}`)
      url.searchParams.set('format', 'json')
      body = await upstreamFetch(url.toString())
    } else if (req.provider === 'vimeo') {
      const url = new URL('https://vimeo.com/api/oembed.json')
      url.searchParams.set('url', `https://vimeo.com/${req.id}`)
      body = await upstreamFetch(url.toString())
    } else if (req.provider === 'dailymotion') {
      const url = new URL('https://www.dailymotion.com/services/oembed')
      url.searchParams.set('url', `https://www.dailymotion.com/video/${req.id}`)
      url.searchParams.set('format', 'json')
      body = await upstreamFetch(url.toString())
    } else {
      const token = await getTwitchToken()
      const headers = { 'Client-Id': env.TWITCH_CLIENT_ID, Authorization: `Bearer ${token}` }
      const path = req.kind === 'live'
        ? `streams?${new URLSearchParams({ user_login: req.id })}`
        : req.kind === 'video'
          ? `videos?${new URLSearchParams({ id: req.id })}`
          : `clips?${new URLSearchParams({ id: req.id })}`
      body = await upstreamFetch(`https://api.twitch.tv/helix/${path}`, { headers })
      const item = Array.isArray(body?.data) ? body.data[0] : null
      return {
        title: item?.title,
        thumbnailUrl: item?.thumbnail_url?.replace('{width}', '640').replace('{height}', '360'),
      }
    }

    return { title: body?.title, thumbnailUrl: body?.thumbnail_url }
  }

  function pruneRateTable(cutoff) {
    for (const [address, times] of hitLog) {
      if (!times.some((time) => time > cutoff)) hitLog.delete(address)
    }
  }

  function allowRequest(ip) {
    const cutoff = now() - RATE_WINDOW_MS
    if (hitLog.size >= rateTableMax) pruneRateTable(cutoff)
    const recent = (hitLog.get(ip) ?? []).filter((time) => time > cutoff)
    if (recent.length >= RATE_MAX) {
      hitLog.set(ip, recent)
      return false
    }
    recent.push(now())
    hitLog.set(ip, recent)
    return true
  }

  function cacheGet(key) {
    const entry = cache.get(key)
    if (!entry) return null
    if (now() - entry.at > CACHE_TTL_MS) {
      cache.delete(key)
      return null
    }
    return entry.body
  }

  function cacheSet(key, body) {
    if (cache.size >= CACHE_MAX_ENTRIES) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) cache.delete(oldest)
    }
    cache.set(key, { at: now(), body })
  }

  function send(res, status, body, headers) {
    res.writeHead(status, {
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      ...(body !== null ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
      ...headers,
    })
    res.end(body === null ? undefined : JSON.stringify(body))
  }

  async function handle(req, res) {
    const origin = req.headers?.origin
    // Only the configured origin may call the proxy from a browser. A missing origin (server-to-server) is allowed.
    if (origin && origin !== allowedOrigin) {
      return send(res, 403, { error: 'Origin not allowed.' }, {})
    }
    const cors = origin
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Accept', Vary: 'Origin' }
      : {}

    if (req.method === 'OPTIONS') return send(res, 204, null, cors)
    if (req.method === 'GET' && new URL(req.url ?? '/', 'http://localhost').pathname === '/healthz') {
      return send(res, 200, { status: 'ok' }, {})
    }
    if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed.' }, { ...cors, Allow: 'GET, OPTIONS' })

    const ip = req.socket?.remoteAddress ?? 'unknown'
    if (!allowRequest(ip)) return send(res, 429, { error: 'Too many requests. Please wait a moment.' }, { ...cors, 'Retry-After': '60' })

    const parsed = parseRequest(new URL(req.url ?? '/', 'http://localhost'))
    if (!parsed.ok) return send(res, parsed.status, { error: parsed.message }, cors)

    const key = parsed.mode === 'metadata'
      ? `metadata|${parsed.provider}|${parsed.kind}|${parsed.id}`
      : `${parsed.mode}|${parsed.provider}|${parsed.q.toLowerCase()}|${parsed.limit}`
    const cached = cacheGet(key)
    if (cached) return send(res, 200, cached, { ...cors, 'Cache-Control': 'private, max-age=60' })

    try {
      if (parsed.mode === 'metadata') {
        const upstream = await fetchMetadata(parsed)
        const title = clean(upstream.title, 200)
        if (!title) return send(res, 404, { error: 'Title metadata is not available for this stream.' }, cors)
        const metadata = { title, thumbnailUrl: httpsOrNull(upstream.thumbnailUrl) }
        cacheSet(key, metadata)
        return send(res, 200, metadata, { ...cors, 'Cache-Control': 'private, max-age=60' })
      }
      const body = { results: await fetchResults(parsed) }
      cacheSet(key, body)
      return send(res, 200, body, { ...cors, 'Cache-Control': 'private, max-age=60' })
    } catch (error) {
      if (error instanceof ProxyError) return send(res, error.status, { error: error.message }, cors)
      // Log the error type only: messages from upstream can contain request details.
      console.error('search proxy error:', error?.name ?? 'unknown')
      return send(res, 502, { error: 'Search is temporarily unavailable. Please try again later.' }, cors)
    }
  }
  handle.stats = () => ({ trackedClients: hitLog.size })
  return handle
}

// Start a server when run directly: node server/discoveryProxy.mjs
const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  const port = Number(process.env.PORT ?? process.env.DISCOVERY_PORT ?? 8787)
  if (!process.env.ALLOWED_ORIGIN) console.warn('ALLOWED_ORIGIN is not set: browser requests will be refused.')
  createServer(createDiscoveryHandler({ env: process.env })).listen(port, () => {
    console.log(`StreamFree search proxy listening on port ${port}`)
  })
}
