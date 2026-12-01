import { describe, it, expect } from 'vitest'
import { parseMediaUrl } from '../lib/parseMediaUrl'
import type { SavedMedia } from '../types/media'
import * as logic from './logic'
import { LIMITS } from './types'
import { sanitizeMedia, sanitizeMediaList, sanitizePlaylist, sanitizeProgressList, sanitizePreferences } from './validators'

const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
const VIMEO = 'https://vimeo.com/123456789'
const DM = 'https://www.dailymotion.com/video/x7tgad0'
const LIVE = 'https://www.twitch.tv/somechannel'

function media(url: string, title = 'Title'): SavedMedia {
  const parsed = parseMediaUrl(url)
  if (!parsed) throw new Error(`fixture is not a supported URL: ${url}`)
  return { ...parsed, title, savedAt: 1 }
}

describe('sanitizeMedia', () => {
  it('rejects unsupported hosts and dangerous schemes', () => {
    expect(sanitizeMedia({ originalUrl: 'javascript:alert(1)' })).toBeNull()
    expect(sanitizeMedia({ originalUrl: 'https://evil.example.com/watch?v=dQw4w9WgXcQ' })).toBeNull()
    expect(sanitizeMedia({ originalUrl: 'not a url' })).toBeNull()
    expect(sanitizeMedia('string')).toBeNull()
    expect(sanitizeMedia(null)).toBeNull()
  })

  it('re-derives the canonical URL and drops unknown fields', () => {
    const result = sanitizeMedia({
      originalUrl: YT,
      canonicalUrl: 'https://attacker.example/x',
      isAdmin: true,
      provider: 'vimeo',
      title: 'Hello',
      savedAt: 42,
    })
    expect(result).not.toBeNull()
    expect(result!.provider).toBe('youtube')
    expect(result!.canonicalUrl).toBe(parseMediaUrl(YT)!.canonicalUrl)
    expect(result).not.toHaveProperty('isAdmin')
  })

  it('caps overly long titles and falls back when the title is missing', () => {
    expect(sanitizeMedia({ originalUrl: YT, title: 'x'.repeat(500) })!.title).toHaveLength(200)
    expect(sanitizeMedia({ originalUrl: YT })!.title).toBe('YouTube video')
  })

  it('keeps only https video thumbnails in saved media', () => {
    expect(sanitizeMedia({ originalUrl: YT, thumbnailUrl: 'https://i.ytimg.com/video.jpg' })?.thumbnailUrl)
      .toBe('https://i.ytimg.com/video.jpg')
    expect(sanitizeMedia({ originalUrl: YT, thumbnailUrl: 'javascript:alert(1)' })?.thumbnailUrl).toBeUndefined()
  })
})

describe('sanitizeMediaList', () => {
  it('drops duplicates and enforces the cap, counting what was dropped', () => {
    const result = sanitizeMediaList([{ originalUrl: YT }, { originalUrl: YT }, { originalUrl: VIMEO }, { originalUrl: DM }], 2)
    expect(result.items).toHaveLength(2)
    expect(result.dropped).toBe(2)
  })

  it('returns an empty list for non-array input', () => {
    expect(sanitizeMediaList('nope', 10)).toEqual({ items: [], dropped: 0 })
  })
})

describe('sanitizePlaylist', () => {
  it('rejects ids outside a safe pattern', () => {
    expect(sanitizePlaylist({ id: '../etc', name: 'x', items: [] })).toBeNull()
    expect(sanitizePlaylist({ id: '', name: 'x', items: [] })).toBeNull()
  })

  it('rejects blank names and trims and truncates valid ones', () => {
    expect(sanitizePlaylist({ id: 'abc', name: '   ', items: [] })).toBeNull()
    const playlist = sanitizePlaylist({ id: 'abc', name: `  ${'n'.repeat(200)}  `, items: [] })
    expect(playlist!.name).toHaveLength(LIMITS.playlistNameLength)
  })

  it('keeps only valid items', () => {
    const playlist = sanitizePlaylist({ id: 'abc', name: 'Mix', items: [{ originalUrl: YT }, { originalUrl: 'bad' }] })
    expect(playlist!.items).toHaveLength(1)
  })
})

describe('sanitizeProgressList', () => {
  it('clamps position to the known duration and drops zero positions', () => {
    const entries = sanitizeProgressList([
      { media: { originalUrl: YT }, position: 900, duration: 300, updatedAt: 1 },
      { media: { originalUrl: VIMEO }, position: 0, duration: 300, updatedAt: 1 },
    ])
    expect(entries).toHaveLength(1)
    expect(entries[0].position).toBe(300)
  })

  it('ignores non-finite numbers', () => {
    const entries = sanitizeProgressList([{ media: { originalUrl: YT }, position: 'x', duration: 300 }])
    expect(entries).toHaveLength(0)
  })
})

describe('sanitizePreferences', () => {
  it('uses defaults for missing or wrongly typed values', () => {
    expect(sanitizePreferences(undefined)).toEqual({ resumePlayback: true, autoAdvanceQueue: true, recordHistory: true, theaterMode: false })
    expect(sanitizePreferences({ resumePlayback: 'yes', recordHistory: false })).toEqual({
      resumePlayback: true,
      autoAdvanceQueue: true,
      recordHistory: false,
      theaterMode: false,
    })
  })
})

describe('playlist operations', () => {
  const now = 1000

  it('creates a playlist with a trimmed name, newest first', () => {
    const result = logic.createPlaylist([], '  Late night  ', now)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value[0].name).toBe('Late night')
      expect(result.value[0].items).toEqual([])
    }
  })

  it('rejects empty and overlong names', () => {
    expect(logic.createPlaylist([], '   ', now).ok).toBe(false)
    expect(logic.createPlaylist([], 'x'.repeat(LIMITS.playlistNameLength + 1), now).ok).toBe(false)
  })

  it('stops creating playlists at the limit', () => {
    const full = Array.from({ length: LIMITS.playlists }, (_, i) => ({ id: `p${i}`, name: 'n', createdAt: 0, updatedAt: 0, items: [] }))
    expect(logic.createPlaylist(full, 'extra', now).ok).toBe(false)
  })

  it('prevents duplicate items in a playlist', () => {
    const created = logic.createPlaylist([], 'A', now)
    if (!created.ok) throw new Error('setup failed')
    const id = created.value[0].id
    const first = logic.addToPlaylist(created.value, id, media(YT), now)
    expect(first.ok).toBe(true)
    if (!first.ok) return
    const second = logic.addToPlaylist(first.value, id, media(YT), now)
    expect(second.ok).toBe(false)
  })

  it('moves items within bounds and ignores out-of-range moves', () => {
    const base = [{ id: 'p', name: 'A', createdAt: 0, updatedAt: 0, items: [media(YT), media(VIMEO)] }]
    const moved = logic.movePlaylistItem(base, 'p', 0, 1, now)[0].items.map((i) => i.provider)
    expect(moved).toEqual(['vimeo', 'youtube'])
    expect(logic.movePlaylistItem(base, 'p', 0, -1, now)).toEqual(base)
    expect(logic.movePlaylistItem(base, 'p', 1, 1, now)).toEqual(base)
  })

  it('renames and deletes by id', () => {
    const playlists = [{ id: 'p', name: 'Old', createdAt: 0, updatedAt: 0, items: [] }]
    const renamed = logic.renamePlaylist(playlists, 'p', 'New', now)
    expect(renamed.ok && renamed.value[0].name).toBe('New')
    expect(logic.renamePlaylist(playlists, 'missing', 'New', now).ok).toBe(false)
    expect(logic.deletePlaylist(playlists, 'p')).toEqual([])
  })
})

describe('queue operations', () => {
  it('rejects duplicates and enforces the queue limit', () => {
    const queue = [media(YT)]
    expect(logic.enqueueItem(queue, media(YT)).ok).toBe(false)
    const full = Array.from({ length: LIMITS.queue }, (_, i) => media(`https://www.youtube.com/watch?v=abcdefghij${String.fromCharCode(65 + (i % 26))}`, `t${i}`))
    expect(logic.enqueueItem(full.map((m, i) => ({ ...m, canonicalUrl: `https://x.example/${i}` })), media(VIMEO)).ok).toBe(false)
  })

  it('shifts the first item off the front', () => {
    const { next, rest } = logic.shiftQueue([media(YT), media(VIMEO)])
    expect(next!.provider).toBe('youtube')
    expect(rest.map((m) => m.provider)).toEqual(['vimeo'])
    expect(logic.shiftQueue([]).next).toBeUndefined()
  })
})

describe('resume positions', () => {
  it('only resumes after the minimum and before the end margin', () => {
    expect(logic.shouldResume(3, 600)).toBe(false)
    expect(logic.shouldResume(120, 600)).toBe(true)
    expect(logic.shouldResume(595, 600)).toBe(false)
    expect(logic.shouldResume(120, 0)).toBe(true)
  })

  it('never stores live media', () => {
    const progress = logic.upsertProgress([], media(LIVE), 120, 0, 1)
    expect(progress).toEqual([])
  })

  it('removes an entry once playback reaches the end', () => {
    const start = logic.upsertProgress([], media(YT), 120, 600, 1)
    expect(start).toHaveLength(1)
    expect(logic.upsertProgress(start, media(YT), 598, 600, 2)).toEqual([])
  })

  it('keeps the newest entries and caps the list', () => {
    let progress: ReturnType<typeof logic.upsertProgress> = []
    for (let i = 0; i < LIMITS.progress + 5; i++) {
      progress = logic.upsertProgress(progress, { ...media(VIMEO), canonicalUrl: `https://vimeo.com/${100000000 + i}` }, 60, 600, i)
    }
    expect(progress).toHaveLength(LIMITS.progress)
    expect(progress[0].updatedAt).toBe(LIMITS.progress + 4)
  })
})
