import type { ParsedMedia, ProviderAdapter, ProviderId } from '../types/media'

const cleanHost = (url: URL) => url.hostname.toLowerCase().replace(/^www\./, '')

function makeResult(
  originalUrl: string,
  url: URL,
  provider: Exclude<ProviderId, 'unknown'>,
  providerLabel: string,
  mediaId: string,
  kind: ParsedMedia['kind'],
  routeHint: string,
): ParsedMedia | null {
  if (!mediaId) return null
  return {
    originalUrl,
    canonicalUrl: url.toString(),
    provider,
    providerLabel,
    mediaId,
    kind,
    routeHint,
  }
}

const youtube: ProviderAdapter = {
  id: 'youtube',
  label: 'YouTube',
  hosts: ['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'youtube-nocookie.com'],
  canHandle: (url) => [
    'youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'youtube-nocookie.com',
  ].includes(cleanHost(url)),
  parse: (url, originalUrl) => {
    const host = cleanHost(url)
    const parts = url.pathname.split('/').filter(Boolean)
    let mediaId = ''
    let kind: ParsedMedia['kind'] = 'video'
    let routeHint = 'watch'

    if (host === 'youtu.be') {
      mediaId = parts[0] ?? ''
      routeHint = 'short-link'
    } else if (url.pathname === '/watch') {
      mediaId = url.searchParams.get('v') ?? ''
      routeHint = 'watch'
    } else if (['live', 'shorts', 'embed', 'v'].includes(parts[0] ?? '')) {
      const route = parts[0]
      mediaId = parts[1] ?? ''
      routeHint = route
      if (route === 'live') kind = 'live'
      if (route === 'shorts') kind = 'short'
    } else {
      return null
    }

    // YouTube video IDs are 11 URL-safe characters.
    if (!/^[A-Za-z0-9_-]{11}$/.test(mediaId)) return null
    return makeResult(originalUrl, url, 'youtube', 'YouTube', mediaId, kind, routeHint)
  },
}

const twitch: ProviderAdapter = {
  id: 'twitch',
  label: 'Twitch',
  hosts: ['twitch.tv', 'm.twitch.tv', 'clips.twitch.tv'],
  canHandle: (url) => ['twitch.tv', 'm.twitch.tv', 'clips.twitch.tv'].includes(cleanHost(url)),
  parse: (url, originalUrl) => {
    const host = cleanHost(url)
    const parts = url.pathname.split('/').filter(Boolean)
    let mediaId = ''
    let kind: ParsedMedia['kind'] = 'live'
    let routeHint = 'channel'

    if (host === 'clips.twitch.tv') {
      mediaId = parts[0] ?? ''
      kind = 'clip'
      routeHint = 'clip'
    } else if (parts[0] === 'videos' && parts[1]) {
      mediaId = parts[1]
      kind = 'video'
      routeHint = 'vod'
    } else if (parts[0] === 'clip' && parts[1]) {
      mediaId = parts[1]
      kind = 'clip'
      routeHint = 'clip'
    } else if (parts.length >= 3 && parts[1] === 'clip') {
      mediaId = parts[2]
      kind = 'clip'
      routeHint = 'clip'
    } else if (parts[0] && !['directory', 'downloads', 'jobs', 'p', 'settings', 'subscriptions'].includes(parts[0])) {
      mediaId = parts[0]
      kind = 'live'
      routeHint = 'channel'
    }

    if (!/^[A-Za-z0-9_:-]{2,100}$/.test(mediaId)) return null
    return makeResult(originalUrl, url, 'twitch', 'Twitch', mediaId, kind, routeHint)
  },
}

const vimeo: ProviderAdapter = {
  id: 'vimeo',
  label: 'Vimeo',
  hosts: ['vimeo.com', 'player.vimeo.com'],
  canHandle: (url) => ['vimeo.com', 'player.vimeo.com'].includes(cleanHost(url)),
  parse: (url, originalUrl) => {
    const host = cleanHost(url)
    const parts = url.pathname.split('/').filter(Boolean)
    let mediaId = ''
    let routeHint = 'video'

    if (host === 'player.vimeo.com' && parts[0] === 'video') {
      mediaId = parts[1] ?? ''
      routeHint = 'player'
    } else {
      mediaId = [...parts].reverse().find((part) => /^\d+$/.test(part)) ?? ''
      if (parts.includes('showcase')) routeHint = 'showcase-video'
    }

    if (!/^\d{5,15}$/.test(mediaId)) return null
    return makeResult(originalUrl, url, 'vimeo', 'Vimeo', mediaId, 'video', routeHint)
  },
}

const dailymotion: ProviderAdapter = {
  id: 'dailymotion',
  label: 'Dailymotion',
  hosts: ['dailymotion.com', 'dai.ly'],
  canHandle: (url) => ['dailymotion.com', 'dai.ly'].includes(cleanHost(url)),
  parse: (url, originalUrl) => {
    const host = cleanHost(url)
    const parts = url.pathname.split('/').filter(Boolean)
    let mediaId = ''
    let routeHint = 'video'

    if (host === 'dai.ly') {
      mediaId = parts[0] ?? ''
      routeHint = 'short-link'
    } else {
      const videoIndex = parts.indexOf('video')
      if (videoIndex >= 0) mediaId = parts[videoIndex + 1] ?? ''
      if (parts.includes('embed')) routeHint = 'embed'
    }

    // Dailymotion IDs commonly start with x and are followed by alphanumerics.
    if (!/^x[A-Za-z0-9]{5,}$/.test(mediaId)) return null
    return makeResult(originalUrl, url, 'dailymotion', 'Dailymotion', mediaId, 'video', routeHint)
  },
}

export const providerAdapters: readonly ProviderAdapter[] = [
  youtube,
  twitch,
  vimeo,
  dailymotion,
]

export function getProviderAdapter(url: URL): ProviderAdapter | undefined {
  return providerAdapters.find((adapter) => adapter.canHandle(url))
}
