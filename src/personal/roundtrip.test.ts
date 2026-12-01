import { describe, it, expect, beforeEach } from 'vitest'
import { parseMediaUrl } from '../lib/parseMediaUrl'
import { useAppStore } from '../store/useAppStore'
import { usePersonalStore } from './usePersonalStore'
import { buildExportText, parseImportText, type ExportableData } from './dataTransfer'

/** Integration: real stores, real export text, real validation. Nothing is mocked. */

const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
const VIMEO = 'https://vimeo.com/123456789'

function snapshot(): ExportableData {
  const app = useAppStore.getState()
  const personal = usePersonalStore.getState()
  return {
    history: app.history,
    favorites: app.favorites,
    theme: app.theme,
    playlists: personal.playlists,
    queue: personal.queue,
    progress: personal.progress,
    preferences: personal.preferences,
    searchHistory: personal.searchHistory,
  }
}

function wipe() {
  useAppStore.setState({ history: [], favorites: [], theme: 'dark' })
  usePersonalStore.getState().clearEverything()
}

function seed() {
  usePersonalStore.getState().createPlaylist('Mix')
  usePersonalStore.getState().recordProgress(parseMediaUrl(YT)!, 120, 600)
  usePersonalStore.getState().setPreference('theaterMode', true)
  usePersonalStore.getState().recordSearch('lofi')
  useAppStore.getState().addToHistory({ ...parseMediaUrl(VIMEO)!, title: 'V', savedAt: 1 })
  useAppStore.getState().toggleFavorite({ ...parseMediaUrl(YT)!, title: 'F', savedAt: 2 })
  useAppStore.getState().setTheme('light')
}

describe('export, delete and import round trip', () => {
  beforeEach(() => {
    window.localStorage.clear()
    wipe()
  })

  it('restores everything the user had', () => {
    seed()
    const before = snapshot()
    const text = buildExportText(before)

    wipe()
    expect(snapshot().playlists).toHaveLength(0)

    const outcome = parseImportText(text)
    if (!outcome.ok) throw new Error(outcome.error)
    expect(outcome.dropped).toBe(0)
    useAppStore.getState().replaceHistoryAndFavorites({
      history: outcome.data.history,
      favorites: outcome.data.favorites,
      theme: outcome.data.theme,
    })
    usePersonalStore.getState().replaceData({
      playlists: outcome.data.playlists,
      queue: outcome.data.queue,
      progress: outcome.data.progress,
      preferences: outcome.data.preferences,
      searchHistory: outcome.data.searchHistory,
    })

    const after = snapshot()
    expect(after.playlists.map((p) => p.name)).toEqual(['Mix'])
    expect(after.history.map((h) => h.canonicalUrl)).toEqual(before.history.map((h) => h.canonicalUrl))
    expect(after.favorites.map((f) => f.canonicalUrl)).toEqual(before.favorites.map((f) => f.canonicalUrl))
    expect(after.progress.map((p) => p.position)).toEqual([120])
    expect(after.preferences).toEqual(before.preferences)
    expect(after.searchHistory).toEqual(['lofi'])
    expect(after.theme).toBe('light')
  })

  it('rejects a tampered backup and leaves current data untouched', () => {
    seed()
    const tampered = buildExportText(snapshot()).replace('"format": "streamfree-export"', '"format": "something-else"')
    const outcome = parseImportText(tampered)
    expect(outcome.ok).toBe(false)
    expect(snapshot().playlists).toHaveLength(1)
  })
})
