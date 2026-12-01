import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { SavedMedia } from '../types/media'
import { safeStateStorage } from '../storage/safeStorage'
import { LIMITS } from '../personal/types'
import { sanitizeMediaList, sanitizeTheme } from '../personal/validators'

interface AppState {
  history: SavedMedia[]
  favorites: SavedMedia[]
  theme: 'dark' | 'light'
  addToHistory: (item: SavedMedia) => void
  updateHistoryMetadata: (canonicalUrl: string, metadata: Pick<SavedMedia, 'title'> & { thumbnailUrl?: string }) => void
  toggleFavorite: (item: SavedMedia) => void
  removeHistoryItem: (canonicalUrl: string) => void
  clearHistory: () => void
  clearFavorites: () => void
  removeFavorite: (canonicalUrl: string) => void
  setTheme: (theme: 'dark' | 'light') => void
  replaceHistoryAndFavorites: (data: { history: SavedMedia[]; favorites: SavedMedia[]; theme: 'dark' | 'light' }) => void
  resetAppearance: () => void
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      history: [],
      favorites: [],
      theme: 'dark',
      addToHistory: (item) => set((state) => ({
        history: [item, ...state.history.filter((entry) => entry.canonicalUrl !== item.canonicalUrl)].slice(0, LIMITS.history),
      })),
      updateHistoryMetadata: (canonicalUrl, metadata) => set((state) => ({
        history: state.history.map((entry) => entry.canonicalUrl === canonicalUrl
          ? { ...entry, ...metadata }
          : entry),
      })),
      toggleFavorite: (item) => {
        const exists = get().favorites.some((entry) => entry.canonicalUrl === item.canonicalUrl)
        set((state) => ({
          favorites: exists
            ? state.favorites.filter((entry) => entry.canonicalUrl !== item.canonicalUrl)
            : [item, ...state.favorites].slice(0, LIMITS.favorites),
        }))
      },
      removeHistoryItem: (canonicalUrl) => set((state) => ({
        history: state.history.filter((entry) => entry.canonicalUrl !== canonicalUrl),
      })),
      clearHistory: () => set({ history: [] }),
      clearFavorites: () => set({ favorites: [] }),
      removeFavorite: (canonicalUrl) => set((state) => ({
        favorites: state.favorites.filter((entry) => entry.canonicalUrl !== canonicalUrl),
      })),
      setTheme: (theme) => set({ theme }),
      replaceHistoryAndFavorites: (data) => set({ history: data.history, favorites: data.favorites, theme: data.theme }),
      resetAppearance: () => set({ theme: 'dark' }),
    }),
    {
      name: 'streamfree-v1',
      version: 1,
      storage: createJSONStorage(() => safeStateStorage),
      partialize: (state) => ({ history: state.history, favorites: state.favorites, theme: state.theme }),
      merge: (persisted, current) => {
        const stored = (typeof persisted === 'object' && persisted !== null ? persisted : {}) as Record<string, unknown>
        return {
          ...current,
          history: sanitizeMediaList(stored.history, LIMITS.history).items,
          favorites: sanitizeMediaList(stored.favorites, LIMITS.favorites).items,
          theme: sanitizeTheme(stored.theme),
        }
      },
    },
  ),
)
