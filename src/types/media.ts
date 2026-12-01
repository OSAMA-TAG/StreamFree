export type ProviderId = 'youtube' | 'twitch' | 'vimeo' | 'dailymotion' | 'unknown'
export type MediaKind = 'video' | 'live' | 'clip' | 'short' | 'unknown'

export interface ParsedMedia {
  originalUrl: string
  canonicalUrl: string
  provider: ProviderId
  providerLabel: string
  mediaId: string
  kind: MediaKind
  /** A route hint only; it does not confirm public availability or live status. */
  routeHint: string
}

export interface SavedMedia extends ParsedMedia {
  savedAt: number
  title: string
  thumbnailUrl?: string
}

export interface ProviderAdapter {
  id: Exclude<ProviderId, 'unknown'>
  label: string
  hosts: readonly string[]
  canHandle: (url: URL) => boolean
  parse: (url: URL, originalUrl: string) => ParsedMedia | null
}
