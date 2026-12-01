import { describe, it, expect, beforeEach } from 'vitest'
import { parseMediaUrl } from '../lib/parseMediaUrl'
import { usePersonalStore } from './usePersonalStore'
import { DEFAULT_PREFERENCES } from './types'

const KEY = 'streamfree-personal-v1'
const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
const VIMEO = 'https://vimeo.com/123456789'

const parsed = (url: string) => parseMediaUrl(url)!
const saved = (url: string) => ({ ...parsed(url), title: 'T', savedAt: 1 })

describe('usePersonalStore', () => {
  beforeEach(() => {
    window.localStorage.clear()
    usePersonalStore.getState().clearEverything()
  })

  it('persists playlists to localStorage on this device', () => {
    const result = usePersonalStore.getState().createPlaylist('Evening')
    expect(result.ok).toBe(true)
    const stored = JSON.parse(window.localStorage.getItem(KEY)!)
    expect(stored.state.playlists).toHaveLength(1)
    expect(stored.state.playlists[0].name).toBe('Evening')
  })

  it('ignores progress recording when resume is disabled', () => {
    usePersonalStore.getState().setPreference('resumePlayback', false)
    usePersonalStore.getState().recordProgress(parsed(YT), 120, 600)
    expect(usePersonalStore.getState().progress).toEqual([])
  })

  it('records progress with a sensible title when resume is enabled', () => {
    usePersonalStore.getState().recordProgress(parsed(YT), 120, 600)
    const [entry] = usePersonalStore.getState().progress
    expect(entry.position).toBe(120)
    expect(entry.media.title).toBe('YouTube video')
  })

  it('pops the next queued item and leaves the rest', () => {
    usePersonalStore.getState().enqueue(saved(YT))
    usePersonalStore.getState().enqueue(saved(VIMEO))
    const next = usePersonalStore.getState().popNextFromQueue()
    expect(next?.provider).toBe('youtube')
    expect(usePersonalStore.getState().queue.map((m) => m.provider)).toEqual(['vimeo'])
  })

  it('returns undefined from an empty queue', () => {
    expect(usePersonalStore.getState().popNextFromQueue()).toBeUndefined()
  })

  it('restores valid data on reload and discards invalid entries', () => {
    window.localStorage.setItem(KEY, JSON.stringify({
      state: {
        playlists: [{ id: 'ok1', name: 'Good', createdAt: 1, updatedAt: 1, items: [{ originalUrl: YT }, { originalUrl: 'javascript:bad' }] }],
        queue: [{ originalUrl: 'https://evil.example/x' }, { originalUrl: VIMEO }],
        progress: 'not-an-array',
        preferences: { resumePlayback: 'nope' },
      },
      version: 1,
    }))
    void usePersonalStore.persist.rehydrate()
    const state = usePersonalStore.getState()
    expect(state.playlists[0].items).toHaveLength(1)
    expect(state.queue).toHaveLength(1)
    expect(state.queue[0].provider).toBe('vimeo')
    expect(state.progress).toEqual([])
    expect(state.preferences).toEqual(DEFAULT_PREFERENCES)
  })

  it('keeps a backup and starts clean when stored JSON is corrupt', () => {
    window.localStorage.setItem(KEY, '{broken')
    void usePersonalStore.persist.rehydrate()
    expect(usePersonalStore.getState().playlists).toEqual([])
    expect(window.localStorage.getItem(`${KEY}:corrupt-backup`)).toBe('{broken')
  })

  it('clears everything, including preferences, in one step', () => {
    usePersonalStore.getState().createPlaylist('Temp')
    usePersonalStore.getState().setPreference('recordHistory', false)
    usePersonalStore.getState().clearEverything()
    expect(usePersonalStore.getState().playlists).toEqual([])
    expect(usePersonalStore.getState().preferences).toEqual(DEFAULT_PREFERENCES)
  })
})
