import type { SavedMedia } from '../types/media'
import { LIMITS, type PlaybackProgress, type Playlist, type Preferences } from './types'
import { sanitizeMediaList, sanitizePlaylists, sanitizePreferences, sanitizeProgressList, sanitizeSearchHistory, sanitizeTheme } from './validators'

/**
 * Optional export/import of personal data as a single JSON file the user keeps.
 * Import validates every field and never trusts the file's contents.
 */

export const EXPORT_FORMAT = 'streamfree-export'
export const EXPORT_VERSION = 1
/** Rejects absurdly large files before parsing them. */
export const MAX_IMPORT_CHARS = 2_000_000

export interface ExportableData {
  history: SavedMedia[]
  favorites: SavedMedia[]
  theme: 'dark' | 'light'
  playlists: Playlist[]
  queue: SavedMedia[]
  progress: PlaybackProgress[]
  preferences: Preferences
  searchHistory: string[]
}

export function buildExportText(data: ExportableData, now: Date = new Date()): string {
  return JSON.stringify(
    { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now.toISOString(), data },
    null,
    2,
  )
}

export type ImportOutcome =
  | { ok: true; data: ExportableData; dropped: number }
  | { ok: false; error: string }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const rawCount = (value: unknown): number => (Array.isArray(value) ? value.length : 0)

export function parseImportText(text: string): ImportOutcome {
  if (text.length > MAX_IMPORT_CHARS) return { ok: false, error: 'This file is too large to be a StreamFree export.' }

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' }
  }

  if (!isRecord(parsed) || parsed.format !== EXPORT_FORMAT) {
    return { ok: false, error: 'This file is not a StreamFree export.' }
  }
  if (parsed.version !== EXPORT_VERSION) {
    return { ok: false, error: `This export uses an unsupported version (${String(parsed.version)}).` }
  }
  if (!isRecord(parsed.data)) return { ok: false, error: 'The export does not contain any data.' }

  const d = parsed.data
  const history = sanitizeMediaList(d.history, LIMITS.history)
  const favorites = sanitizeMediaList(d.favorites, LIMITS.favorites)
  const queue = sanitizeMediaList(d.queue, LIMITS.queue)
  const playlists = sanitizePlaylists(d.playlists)
  const progress = sanitizeProgressList(d.progress)

  const dropped =
    history.dropped +
    favorites.dropped +
    queue.dropped +
    (rawCount(d.playlists) - playlists.length) +
    (rawCount(d.progress) - progress.length)

  return {
    ok: true,
    dropped,
    data: {
      history: history.items,
      favorites: favorites.items,
      theme: sanitizeTheme(d.theme),
      playlists,
      queue: queue.items,
      progress,
      preferences: sanitizePreferences(d.preferences),
      searchHistory: sanitizeSearchHistory(d.searchHistory),
    },
  }
}
