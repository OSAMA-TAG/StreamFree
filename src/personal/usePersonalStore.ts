import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { ParsedMedia, SavedMedia } from '../types/media'
import { safeStateStorage } from '../storage/safeStorage'
import * as logic from './logic'
import type { Result } from './logic'
import { DEFAULT_PREFERENCES, LIMITS, type PlaybackProgress, type Playlist, type Preferences } from './types'
import { sanitizeMediaList, sanitizePlaylists, sanitizePreferences, sanitizeProgressList, sanitizeSearchHistory } from './validators'

export interface PersonalData {
  playlists: Playlist[]
  queue: SavedMedia[]
  progress: PlaybackProgress[]
  preferences: Preferences
  searchHistory: string[]
}

export interface PersonalState extends PersonalData {
  createPlaylist: (name: string) => Result<string>
  renamePlaylist: (id: string, name: string) => Result<true>
  deletePlaylist: (id: string) => void
  addToPlaylist: (id: string, item: SavedMedia) => Result<true>
  removeFromPlaylist: (id: string, canonicalUrl: string) => void
  movePlaylistItem: (id: string, index: number, direction: -1 | 1) => void
  enqueue: (item: SavedMedia) => Result<true>
  removeFromQueue: (canonicalUrl: string) => void
  setQueue: (items: SavedMedia[]) => void
  clearQueue: () => void
  popNextFromQueue: () => SavedMedia | undefined
  /** Ignored unless resume is enabled, so disabling it stops all position saving. */
  recordProgress: (media: ParsedMedia, position: number, duration: number) => void
  clearProgress: (canonicalUrl: string) => void
  clearAllProgress: () => void
  setPreference: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void
  resetPreferences: () => void
  clearPlaylists: () => void
  recordSearch: (term: string) => void
  clearSearchHistory: () => void
  replaceData: (data: PersonalData) => void
  clearEverything: () => void
}

const ok = (): Result<true> => ({ ok: true, value: true })

export const usePersonalStore = create<PersonalState>()(
  persist(
    (set, get) => ({
      playlists: [],
      queue: [],
      progress: [],
      preferences: DEFAULT_PREFERENCES,
      searchHistory: [],

      createPlaylist: (name) => {
        const result = logic.createPlaylist(get().playlists, name, Date.now())
        if (!result.ok) return result
        set({ playlists: result.value })
        return { ok: true, value: result.value[0].id }
      },
      renamePlaylist: (id, name) => {
        const result = logic.renamePlaylist(get().playlists, id, name, Date.now())
        if (!result.ok) return result
        set({ playlists: result.value })
        return ok()
      },
      deletePlaylist: (id) => set({ playlists: logic.deletePlaylist(get().playlists, id) }),
      addToPlaylist: (id, item) => {
        const result = logic.addToPlaylist(get().playlists, id, item, Date.now())
        if (!result.ok) return result
        set({ playlists: result.value })
        return ok()
      },
      removeFromPlaylist: (id, canonicalUrl) =>
        set({ playlists: logic.removeFromPlaylist(get().playlists, id, canonicalUrl, Date.now()) }),
      movePlaylistItem: (id, index, direction) =>
        set({ playlists: logic.movePlaylistItem(get().playlists, id, index, direction, Date.now()) }),

      enqueue: (item) => {
        const result = logic.enqueueItem(get().queue, item)
        if (!result.ok) return result
        set({ queue: result.value })
        return ok()
      },
      removeFromQueue: (canonicalUrl) => set({ queue: logic.removeFromQueue(get().queue, canonicalUrl) }),
      setQueue: (items) => set({ queue: items.slice(0, LIMITS.queue) }),
      clearQueue: () => set({ queue: [] }),
      popNextFromQueue: () => {
        const { next, rest } = logic.shiftQueue(get().queue)
        if (next) set({ queue: rest })
        return next
      },

      recordProgress: (media, position, duration) => {
        if (!get().preferences.resumePlayback) return
        const now = Date.now()
        const existing = get().progress.find((entry) => entry.media.canonicalUrl === media.canonicalUrl)
        const record: SavedMedia = {
          ...media,
          title: existing?.media.title ?? `${media.providerLabel} ${media.kind === 'live' ? 'stream' : 'video'}`,
          savedAt: existing?.media.savedAt ?? now,
        }
        set({ progress: logic.upsertProgress(get().progress, record, position, duration, now) })
      },
      clearProgress: (canonicalUrl) => set({ progress: logic.clearProgressFor(get().progress, canonicalUrl) }),
      clearAllProgress: () => set({ progress: [] }),

      setPreference: (key, value) => set({ preferences: { ...get().preferences, [key]: value } }),
      resetPreferences: () => set({ preferences: DEFAULT_PREFERENCES }),

      clearPlaylists: () => set({ playlists: [] }),
      recordSearch: (term) => set({ searchHistory: logic.recordSearchTerm(get().searchHistory, term) }),
      clearSearchHistory: () => set({ searchHistory: [] }),
      replaceData: (data) => set({
        playlists: data.playlists,
        queue: data.queue,
        progress: data.progress,
        preferences: data.preferences,
        searchHistory: data.searchHistory,
      }),
      clearEverything: () => set({
        playlists: [],
        queue: [],
        progress: [],
        preferences: DEFAULT_PREFERENCES,
        searchHistory: [],
      }),
    }),
    {
      name: 'streamfree-personal-v1',
      version: 1,
      storage: createJSONStorage(() => safeStateStorage),
      partialize: (state): PersonalData => ({
        playlists: state.playlists,
        queue: state.queue,
        progress: state.progress,
        preferences: state.preferences,
        searchHistory: state.searchHistory,
      }),
      // Stored data is re-validated on every load, so a hand-edited or damaged store cannot inject bad state.
      merge: (persisted, current) => {
        const stored = (typeof persisted === 'object' && persisted !== null ? persisted : {}) as Record<string, unknown>
        return {
          ...current,
          playlists: sanitizePlaylists(stored.playlists),
          queue: sanitizeMediaList(stored.queue, LIMITS.queue).items,
          progress: sanitizeProgressList(stored.progress),
          preferences: sanitizePreferences(stored.preferences),
          searchHistory: sanitizeSearchHistory(stored.searchHistory),
        }
      },
    },
  ),
)
