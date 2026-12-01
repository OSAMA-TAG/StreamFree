import type { ParsedMedia } from '../types/media'

/** Lifecycle states common to every provider. */
export type PlayerStatus = 'idle' | 'loading' | 'ready' | 'playing' | 'paused' | 'ended' | 'error'

/** Speeds offered wherever a provider supports changing playback rate. */
export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const
export type PlaybackRate = (typeof PLAYBACK_RATES)[number]

export type PlayerErrorCode =
  | 'sdk-load-failed'
  | 'embed-restricted'
  | 'not-found'
  | 'unavailable'
  | 'network'
  | 'unknown'

export interface PlayerError {
  code: PlayerErrorCode
  message: string
}

/** Controls a provider may or may not support. Only supported ones are offered in the UI. */
export interface PlayerCapabilities {
  playPause: boolean
  volume: boolean
  /** Fullscreen is applied to StreamFree's player container, so it works for every provider. */
  fullscreen: boolean
  /** Providers without a reliable programmatic mute/volume API leave this false. */
  muteControl: boolean
  /** Playback position can be read and restored (on-demand video only). */
  resume: boolean
  /** Playback rate can be changed through the provider's documented API. */
  speed: boolean
  /** Relative seeking is available through the provider's documented API (on-demand video only). */
  seek: boolean
}

export interface PlayerSnapshot {
  status: PlayerStatus
  muted: boolean
  error: PlayerError | null
  /** True while the provider is waiting for data. Does not disable controls. */
  buffering: boolean
  rate: PlaybackRate
}

export interface PlayerHandle {
  play: () => void
  pause: () => void
  toggleMute: () => void
  /** Requests fullscreen on the provider's own element. StreamFree uses container fullscreen instead. */
  requestFullscreen: () => void
  /** Only effective when capabilities.speed is true. */
  setRate: (rate: PlaybackRate) => void
  /** Moves the playhead by a number of seconds. Only effective when capabilities.seek is true. */
  seekBy: (seconds: number) => void
  destroy: () => void
}

export interface MountOptions {
  container: HTMLElement
  media: ParsedMedia
  /** The page hostname, required by Twitch for its embed `parent` parameter. */
  parentHost: string
  onStatus: (snapshot: Partial<PlayerSnapshot>) => void
  /** Seconds to start from. Only honoured by adapters whose capabilities.resume is true. */
  startAt?: number
  /** Reports the current position in seconds. Only called by adapters that support resume. */
  onProgress?: (progress: { position: number; duration: number }) => void
  signal: AbortSignal
}

/**
 * A provider adapter mounts the official player into a container and returns a handle.
 * Implementations must be idempotent on destroy and must not leave listeners behind.
 */
export interface PlayerAdapter {
  provider: ParsedMedia['provider']
  capabilities: PlayerCapabilities
  mount: (options: MountOptions) => Promise<PlayerHandle>
}

/** Maps any number to the nearest offered speed, so the UI never displays an unsupported value. */
export function normaliseRate(value: number): PlaybackRate {
  return PLAYBACK_RATES.reduce<PlaybackRate>(
    (best, rate) => (Math.abs(rate - value) < Math.abs(best - value) ? rate : best),
    1,
  )
}
