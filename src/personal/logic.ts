import type { SavedMedia } from '../types/media'
import { LIMITS, type PlaybackProgress, type Playlist } from './types'

/**
 * Pure state transitions for playlists, the queue and resume positions.
 * Kept free of React and storage so every rule can be unit tested.
 */

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error })

export function newId(): string {
  const cryptoApi = globalThis.crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function cleanName(name: string): Result<string> {
  const trimmed = name.trim()
  if (!trimmed) return fail('Give your playlist a name.')
  if (trimmed.length > LIMITS.playlistNameLength) {
    return fail(`Playlist names can be up to ${LIMITS.playlistNameLength} characters.`)
  }
  return { ok: true, value: trimmed }
}

export function createPlaylist(playlists: Playlist[], name: string, now: number): Result<Playlist[]> {
  const cleaned = cleanName(name)
  if (!cleaned.ok) return cleaned
  if (playlists.length >= LIMITS.playlists) return fail(`You can keep up to ${LIMITS.playlists} playlists.`)
  const playlist: Playlist = { id: newId(), name: cleaned.value, createdAt: now, updatedAt: now, items: [] }
  return { ok: true, value: [playlist, ...playlists] }
}

export function renamePlaylist(playlists: Playlist[], id: string, name: string, now: number): Result<Playlist[]> {
  const cleaned = cleanName(name)
  if (!cleaned.ok) return cleaned
  if (!playlists.some((p) => p.id === id)) return fail('That playlist no longer exists.')
  return {
    ok: true,
    value: playlists.map((p) => (p.id === id ? { ...p, name: cleaned.value, updatedAt: now } : p)),
  }
}

export function deletePlaylist(playlists: Playlist[], id: string): Playlist[] {
  return playlists.filter((p) => p.id !== id)
}

export function addToPlaylist(playlists: Playlist[], id: string, item: SavedMedia, now: number): Result<Playlist[]> {
  const target = playlists.find((p) => p.id === id)
  if (!target) return fail('That playlist no longer exists.')
  if (target.items.some((entry) => entry.canonicalUrl === item.canonicalUrl)) {
    return fail(`Already in “${target.name}”.`)
  }
  if (target.items.length >= LIMITS.itemsPerPlaylist) {
    return fail(`“${target.name}” is full (${LIMITS.itemsPerPlaylist} items).`)
  }
  return {
    ok: true,
    value: playlists.map((p) => (p.id === id ? { ...p, items: [...p.items, item], updatedAt: now } : p)),
  }
}

export function removeFromPlaylist(playlists: Playlist[], id: string, canonicalUrl: string, now: number): Playlist[] {
  return playlists.map((p) =>
    p.id === id ? { ...p, items: p.items.filter((entry) => entry.canonicalUrl !== canonicalUrl), updatedAt: now } : p,
  )
}

/** Moves an item one position up (-1) or down (+1). Out-of-range moves are no-ops. */
export function movePlaylistItem(
  playlists: Playlist[],
  id: string,
  index: number,
  direction: -1 | 1,
  now: number,
): Playlist[] {
  return playlists.map((p) => {
    if (p.id !== id) return p
    const target = index + direction
    if (index < 0 || index >= p.items.length || target < 0 || target >= p.items.length) return p
    const items = [...p.items]
    const [moved] = items.splice(index, 1)
    items.splice(target, 0, moved)
    return { ...p, items, updatedAt: now }
  })
}

export function enqueueItem(queue: SavedMedia[], item: SavedMedia): Result<SavedMedia[]> {
  if (queue.some((entry) => entry.canonicalUrl === item.canonicalUrl)) return fail('Already in your queue.')
  if (queue.length >= LIMITS.queue) return fail(`Your queue is full (${LIMITS.queue} items).`)
  return { ok: true, value: [...queue, item] }
}

export function removeFromQueue(queue: SavedMedia[], canonicalUrl: string): SavedMedia[] {
  return queue.filter((entry) => entry.canonicalUrl !== canonicalUrl)
}

/** Takes the first queued item off the front of the queue. */
export function shiftQueue(queue: SavedMedia[]): { next: SavedMedia | undefined; rest: SavedMedia[] } {
  const [next, ...rest] = queue
  return { next, rest }
}

/** Whether a saved position is worth resuming from. */
export function shouldResume(position: number, duration: number): boolean {
  if (!Number.isFinite(position) || position < LIMITS.resumeMinSeconds) return false
  return duration <= 0 || position < duration - LIMITS.resumeEndMarginSeconds
}

/**
 * Saves a playback position. Live media is never stored. A position near the end
 * counts as finished and removes the entry. The list is kept newest first and capped.
 */
export function upsertProgress(
  progress: PlaybackProgress[],
  media: SavedMedia,
  position: number,
  duration: number,
  now: number,
): PlaybackProgress[] {
  if (media.kind === 'live') return progress
  const others = progress.filter((entry) => entry.media.canonicalUrl !== media.canonicalUrl)
  if (!shouldResume(position, duration)) {
    return duration > 0 && position >= duration - LIMITS.resumeEndMarginSeconds ? others : progress
  }
  const entry: PlaybackProgress = {
    media,
    position: duration > 0 ? Math.min(position, duration) : position,
    duration: Math.max(0, duration),
    updatedAt: now,
  }
  return [entry, ...others].slice(0, LIMITS.progress)
}

/** Adds a term to the front of search history, removing any earlier case-insensitive copy. */
export function recordSearchTerm(history: string[], term: string): string[] {
  const cleaned = term.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIMITS.searchTermLength)
  if (!cleaned) return history
  const key = cleaned.toLowerCase()
  return [cleaned, ...history.filter((entry) => entry.toLowerCase() !== key)].slice(0, LIMITS.searchHistory)
}

/** Matching past searches for a partly typed query. Local only, so no request is sent. */
export function suggestSearchTerms(history: string[], typed: string, limit = 5): string[] {
  const needle = typed.trim().toLowerCase()
  if (!needle) return history.slice(0, limit)
  return history.filter((entry) => entry.toLowerCase().includes(needle) && entry.toLowerCase() !== needle).slice(0, limit)
}

export function clearProgressFor(progress: PlaybackProgress[], canonicalUrl: string): PlaybackProgress[] {
  return progress.filter((entry) => entry.media.canonicalUrl !== canonicalUrl)
}
