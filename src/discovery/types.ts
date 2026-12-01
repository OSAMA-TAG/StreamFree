import type { MediaKind } from '../types/media'

export type DiscoveryProvider = 'youtube' | 'twitch' | 'vimeo' | 'dailymotion'
export type ProviderFilter = 'all' | DiscoveryProvider
export type KindFilter = 'all' | 'video' | 'live' | 'clip'

export interface SearchResult {
  provider: DiscoveryProvider
  title: string
  channel: string
  thumbnailUrl: string | null
  /** A canonical, supported URL. Always re-validated with the URL parser before use. */
  url: string
  kind: MediaKind
}

export type DiscoveryErrorCode = 'not-configured' | 'rate-limited' | 'unsupported' | 'upstream' | 'network' | 'bad-response' | 'aborted'

export interface DiscoveryError {
  code: DiscoveryErrorCode
  message: string
}

export type DiscoveryOutcome =
  | { ok: true; results: SearchResult[]; failed: DiscoveryProvider[] }
  | { ok: false; error: DiscoveryError }

export const DISCOVERY_PROVIDERS: readonly DiscoveryProvider[] = ['youtube', 'twitch', 'vimeo', 'dailymotion']
/** Providers whose official API exposes a trending or featured list through the proxy. */
export const FEATURED_PROVIDERS: readonly DiscoveryProvider[] = ['youtube', 'twitch']
