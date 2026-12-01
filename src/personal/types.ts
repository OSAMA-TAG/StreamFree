import type { SavedMedia } from '../types/media'

export interface Playlist {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  items: SavedMedia[]
}

export interface PlaybackProgress {
  media: SavedMedia
  /** Seconds into the video when playback was last saved. */
  position: number
  /** Total length in seconds, or 0 when the provider did not report one. */
  duration: number
  updatedAt: number
}

export interface Preferences {
  /** Save and offer resume positions for supported on-demand videos. */
  resumePlayback: boolean
  /** Start the next queued item automatically when the current one ends. */
  autoAdvanceQueue: boolean
  /** Record opened links in watch history. */
  recordHistory: boolean
  /** Open the watch page with the video widened and secondary panels hidden. */
  theaterMode: boolean
}

export const DEFAULT_PREFERENCES: Preferences = {
  resumePlayback: true,
  autoAdvanceQueue: true,
  recordHistory: true,
  theaterMode: false,
}

export const LIMITS = {
  searchHistory: 20,
  searchTermLength: 80,
  history: 50,
  favorites: 200,
  playlists: 50,
  itemsPerPlaylist: 200,
  queue: 100,
  progress: 100,
  playlistNameLength: 80,
  /** Positions before this many seconds are not worth resuming. */
  resumeMinSeconds: 5,
  /** Positions within this many seconds of the end count as finished. */
  resumeEndMarginSeconds: 10,
  /** Minimum interval between saved progress writes while playing. */
  progressSaveIntervalMs: 5000,
} as const
