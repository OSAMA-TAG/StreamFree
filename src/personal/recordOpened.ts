import type { SavedMedia } from '../types/media'
import { useAppStore } from '../store/useAppStore'
import { usePersonalStore } from './usePersonalStore'

/**
 * Adds an opened link to watch history, but only when the user has history recording turned on.
 * Every place that records history goes through this so the privacy preference is always respected.
 */
export function recordOpenedMedia(item: SavedMedia): void {
  if (!usePersonalStore.getState().preferences.recordHistory) return
  useAppStore.getState().addToHistory(item)
}

/** Builds the route for opening a supported link in the watch page. */
export function watchPath(canonicalUrl: string): string {
  return `/watch?url=${encodeURIComponent(canonicalUrl)}`
}
