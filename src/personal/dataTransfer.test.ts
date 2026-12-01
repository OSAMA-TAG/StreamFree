import { describe, it, expect } from 'vitest'
import { parseMediaUrl } from '../lib/parseMediaUrl'
import { buildExportText, parseImportText, EXPORT_FORMAT, EXPORT_VERSION, MAX_IMPORT_CHARS, type ExportableData } from './dataTransfer'
import type { SavedMedia } from '../types/media'

const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
const VIMEO = 'https://vimeo.com/123456789'

function saved(url: string): SavedMedia {
  return { ...parseMediaUrl(url)!, title: 'T', savedAt: 5 }
}

const sample: ExportableData = {
  history: [saved(YT)],
  favorites: [saved(VIMEO)],
  theme: 'light',
  playlists: [{ id: 'pl1', name: 'Mix', createdAt: 1, updatedAt: 2, items: [saved(YT)] }],
  queue: [saved(VIMEO)],
  progress: [{ media: saved(YT), position: 90, duration: 600, updatedAt: 3 }],
  preferences: { resumePlayback: false, autoAdvanceQueue: true, recordHistory: true, theaterMode: true },
  searchHistory: ['lofi', 'Jazz'],
}

describe('export and import', () => {
  it('round-trips all personal data', () => {
    const outcome = parseImportText(buildExportText(sample))
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.dropped).toBe(0)
    expect(outcome.data.theme).toBe('light')
    expect(outcome.data.playlists[0].items[0].canonicalUrl).toBe(parseMediaUrl(YT)!.canonicalUrl)
    expect(outcome.data.preferences.resumePlayback).toBe(false)
    expect(outcome.data.preferences.theaterMode).toBe(true)
    expect(outcome.data.progress[0].position).toBe(90)
  })

  it('writes the format and version header', () => {
    const parsed = JSON.parse(buildExportText(sample))
    expect(parsed.format).toBe(EXPORT_FORMAT)
    expect(parsed.version).toBe(EXPORT_VERSION)
    expect(typeof parsed.exportedAt).toBe('string')
  })

  it('rejects malformed JSON', () => {
    expect(parseImportText('{oops').ok).toBe(false)
  })

  it('rejects files that are not StreamFree exports', () => {
    const outcome = parseImportText(JSON.stringify({ format: 'something-else', version: 1, data: {} }))
    expect(outcome.ok).toBe(false)
  })

  it('rejects unsupported versions', () => {
    const outcome = parseImportText(JSON.stringify({ format: EXPORT_FORMAT, version: 99, data: {} }))
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.error).toMatch(/unsupported version/)
  })

  it('rejects exports with no data object', () => {
    expect(parseImportText(JSON.stringify({ format: EXPORT_FORMAT, version: 1 })).ok).toBe(false)
  })

  it('rejects oversized input before parsing', () => {
    expect(parseImportText('x'.repeat(MAX_IMPORT_CHARS + 1)).ok).toBe(false)
  })

  it('skips invalid and duplicate entries and reports how many', () => {
    const text = JSON.stringify({
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      data: {
        history: [{ originalUrl: YT }, { originalUrl: YT }, { originalUrl: 'javascript:alert(1)' }],
        favorites: [],
        theme: 'neon',
      },
    })
    const outcome = parseImportText(text)
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.data.history).toHaveLength(1)
    expect(outcome.dropped).toBe(2)
    expect(outcome.data.theme).toBe('dark')
  })
})
