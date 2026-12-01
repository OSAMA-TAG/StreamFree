import { providerAdapters } from './providerAdapters'

export interface DirectMediaFile {
  url: string
  extension: 'mp4' | 'mp3'
  kind: 'video' | 'audio'
  fileName: string
}

const MAX_URL_LENGTH = 2048
const STREAM_CDN_HOSTS = ['googlevideo.com', 'ttvnw.net', 'vimeocdn.com', 'dmcdn.net']

function isProviderHost(hostname: string): boolean {
  const knownHosts = [
    ...providerAdapters.flatMap((adapter) => adapter.hosts),
    ...STREAM_CDN_HOSTS,
  ]
  return knownHosts.some((host) => hostname === host || hostname.endsWith(`.${host}`))
}

function safeFileName(pathSegment: string): string {
  let decoded = pathSegment
  try {
    decoded = decodeURIComponent(pathSegment)
  } catch {
    // Keep the encoded path segment when it contains invalid escapes.
  }

  const withoutExtension = decoded.replace(/\.(mp4|mp3)$/i, '')
  const safe = withoutExtension
    .replace(/[^\w.-]+/g, '-')
    .replace(/^\.+/, '')
    .slice(0, 100)
  return safe || 'streamfree-media'
}

/** Accepts direct HTTPS MP4/MP3 files only, not provider pages or live-stream manifests. */
export function parseDirectMediaUrl(value: string): DirectMediaFile | null {
  const input = value.trim()
  if (!input || input.length > MAX_URL_LENGTH) return null

  let url: URL
  try {
    url = new URL(input)
  } catch {
    return null
  }

  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    (url.port && url.port !== '443') ||
    isProviderHost(url.hostname.toLowerCase())
  ) {
    return null
  }

  const match = url.pathname.match(/\/([^/]+)\.(mp4|mp3)$/i)
  if (!match) return null

  const extension = match[2].toLowerCase() as DirectMediaFile['extension']
  return {
    url: url.toString(),
    extension,
    kind: extension === 'mp4' ? 'video' : 'audio',
    fileName: safeFileName(match[1]),
  }
}
