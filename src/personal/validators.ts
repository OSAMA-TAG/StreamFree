import { parseMediaUrl } from '../lib/parseMediaUrl'
import { sanitizeThumbnail } from '../discovery/validate'
import type { SavedMedia } from '../types/media'
import { DEFAULT_PREFERENCES, LIMITS, type PlaybackProgress, type Playlist, type Preferences } from './types'

/**
 * Validators for data read from storage or imported from a file.
 * Untrusted input is never used as-is: every link is re-parsed with the URL parser, so
 * only supported public URLs can enter the app, and extra fields are dropped.
 */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const finiteNumber = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

export function sanitizeMedia(raw: unknown): SavedMedia | null {
  if (!isRecord(raw)) return null
  const source = typeof raw.originalUrl === 'string'
    ? raw.originalUrl
    : typeof raw.canonicalUrl === 'string' ? raw.canonicalUrl : ''
  const parsed = parseMediaUrl(source)
  if (!parsed) return null
  const fallbackTitle = `${parsed.providerLabel} ${parsed.kind === 'live' ? 'stream' : 'video'}`
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 200) : fallbackTitle
  const thumbnailUrl = sanitizeThumbnail(raw.thumbnailUrl)
  return {
    ...parsed,
    title,
    savedAt: finiteNumber(raw.savedAt, Date.now()),
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
  }
}

/** Sanitises a list of media, dropping invalid and duplicate entries. Reports how many were dropped. */
export function sanitizeMediaList(raw: unknown, max: number): { items: SavedMedia[]; dropped: number } {
  if (!Array.isArray(raw)) return { items: [], dropped: 0 }
  const seen = new Set<string>()
  const items: SavedMedia[] = []
  let dropped = 0
  for (const entry of raw) {
    const media = sanitizeMedia(entry)
    if (!media || seen.has(media.canonicalUrl) || items.length >= max) {
      dropped += 1
      continue
    }
    seen.add(media.canonicalUrl)
    items.push(media)
  }
  return { items, dropped }
}

export function sanitizePlaylist(raw: unknown): Playlist | null {
  if (!isRecord(raw)) return null
  const id = typeof raw.id === 'string' && ID_PATTERN.test(raw.id) ? raw.id : null
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, LIMITS.playlistNameLength) : ''
  if (!id || !name) return null
  const createdAt = finiteNumber(raw.createdAt, Date.now())
  return {
    id,
    name,
    createdAt,
    updatedAt: finiteNumber(raw.updatedAt, createdAt),
    items: sanitizeMediaList(raw.items, LIMITS.itemsPerPlaylist).items,
  }
}

export function sanitizePlaylists(raw: unknown): Playlist[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const playlists: Playlist[] = []
  for (const entry of raw) {
    const playlist = sanitizePlaylist(entry)
    if (!playlist || seen.has(playlist.id) || playlists.length >= LIMITS.playlists) continue
    seen.add(playlist.id)
    playlists.push(playlist)
  }
  return playlists
}

export function sanitizeProgressList(raw: unknown): PlaybackProgress[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const entries: PlaybackProgress[] = []
  for (const entry of raw) {
    if (!isRecord(entry)) continue
    const media = sanitizeMedia(entry.media)
    if (!media || seen.has(media.canonicalUrl)) continue
    const duration = Math.max(0, finiteNumber(entry.duration, 0))
    const rawPosition = Math.max(0, finiteNumber(entry.position, 0))
    if (rawPosition <= 0) continue
    seen.add(media.canonicalUrl)
    entries.push({
      media,
      position: duration > 0 ? Math.min(rawPosition, duration) : rawPosition,
      duration,
      updatedAt: finiteNumber(entry.updatedAt, Date.now()),
    })
    if (entries.length >= LIMITS.progress) break
  }
  return entries
}

export function sanitizePreferences(raw: unknown): Preferences {
  const source = isRecord(raw) ? raw : {}
  const pick = (key: keyof Preferences): boolean =>
    typeof source[key] === 'boolean' ? (source[key] as boolean) : DEFAULT_PREFERENCES[key]
  return {
    resumePlayback: pick('resumePlayback'),
    autoAdvanceQueue: pick('autoAdvanceQueue'),
    recordHistory: pick('recordHistory'),
    theaterMode: pick('theaterMode'),
  }
}

/** Cleans a search term: collapses whitespace, strips control characters, caps length. */
export function cleanSearchTerm(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIMITS.searchTermLength)
}

export function sanitizeSearchHistory(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const terms: string[] = []
  for (const entry of raw) {
    const term = cleanSearchTerm(entry)
    const key = term.toLowerCase()
    if (!term || seen.has(key) || terms.length >= LIMITS.searchHistory) continue
    seen.add(key)
    terms.push(term)
  }
  return terms
}

export function sanitizeTheme(raw: unknown): 'dark' | 'light' {
  return raw === 'light' ? 'light' : 'dark'
}
