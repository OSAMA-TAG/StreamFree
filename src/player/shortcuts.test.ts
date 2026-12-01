import { describe, it, expect } from 'vitest'
import { resolveShortcut, nextRate, SHORTCUT_REFERENCE, type KeyInput, type ShortcutSupport } from './shortcuts'

const FULL: ShortcutSupport = { playPause: true, muteControl: true, seek: true, speed: true }
const NONE: ShortcutSupport = { playPause: false, muteControl: false, seek: false, speed: false }

function key(k: string, overrides: Partial<KeyInput> = {}): KeyInput {
  return { key: k, ctrlKey: false, metaKey: false, altKey: false, interactiveTarget: false, ...overrides }
}

describe('resolveShortcut', () => {
  it('maps the documented keys to actions', () => {
    expect(resolveShortcut(key('k'), FULL)).toEqual({ type: 'toggle-play' })
    expect(resolveShortcut(key(' '), FULL)).toEqual({ type: 'toggle-play' })
    expect(resolveShortcut(key('m'), FULL)).toEqual({ type: 'toggle-mute' })
    expect(resolveShortcut(key('f'), FULL)).toEqual({ type: 'fullscreen' })
    expect(resolveShortcut(key('t'), FULL)).toEqual({ type: 'theater' })
    expect(resolveShortcut(key('?'), FULL)).toEqual({ type: 'help' })
  })

  it('treats uppercase letters the same as lowercase', () => {
    expect(resolveShortcut(key('K'), FULL)).toEqual({ type: 'toggle-play' })
  })

  it('maps seeking keys to 5 and 10 second steps', () => {
    expect(resolveShortcut(key('ArrowLeft'), FULL)).toEqual({ type: 'seek', seconds: -5 })
    expect(resolveShortcut(key('ArrowRight'), FULL)).toEqual({ type: 'seek', seconds: 5 })
    expect(resolveShortcut(key('j'), FULL)).toEqual({ type: 'seek', seconds: -10 })
    expect(resolveShortcut(key('l'), FULL)).toEqual({ type: 'seek', seconds: 10 })
  })

  it('maps speed keys in both directions', () => {
    expect(resolveShortcut(key('>'), FULL)).toEqual({ type: 'rate', direction: 1 })
    expect(resolveShortcut(key(','), FULL)).toEqual({ type: 'rate', direction: -1 })
  })

  it('ignores keys for capabilities the provider lacks', () => {
    expect(resolveShortcut(key('k'), NONE)).toBeNull()
    expect(resolveShortcut(key('ArrowLeft'), NONE)).toBeNull()
    expect(resolveShortcut(key('>'), NONE)).toBeNull()
    expect(resolveShortcut(key('m'), NONE)).toBeNull()
  })

  it('ignores browser and OS combinations', () => {
    expect(resolveShortcut(key('f', { ctrlKey: true }), FULL)).toBeNull()
    expect(resolveShortcut(key('t', { metaKey: true }), FULL)).toBeNull()
    expect(resolveShortcut(key('k', { altKey: true }), FULL)).toBeNull()
  })

  it('never hijacks typing or focused controls', () => {
    expect(resolveShortcut(key('k', { interactiveTarget: true }), FULL)).toBeNull()
    expect(resolveShortcut(key(' ', { interactiveTarget: true }), FULL)).toBeNull()
    expect(resolveShortcut(key('ArrowLeft', { interactiveTarget: true }), FULL)).toBeNull()
  })

  it('does not treat Enter as play/pause', () => {
    expect(resolveShortcut(key('Enter'), FULL)).toBeNull()
  })

  it('returns null for unrelated keys', () => {
    expect(resolveShortcut(key('a'), FULL)).toBeNull()
    expect(resolveShortcut(key('Tab'), FULL)).toBeNull()
  })
})

describe('nextRate', () => {
  it('steps through the offered speeds and clamps at the ends', () => {
    expect(nextRate(1, 1)).toBe(1.25)
    expect(nextRate(1, -1)).toBe(0.75)
    expect(nextRate(2, 1)).toBe(2)
    expect(nextRate(0.5, -1)).toBe(0.5)
  })

  it('snaps an off-list value to the nearest offered speed before stepping', () => {
    expect(nextRate(1.3, 1)).toBe(1.5)
  })
})

describe('shortcut reference', () => {
  it('hides entries the provider cannot honour', () => {
    const visible = SHORTCUT_REFERENCE.filter((entry) => !entry.needs || NONE[entry.needs])
    expect(visible.map((entry) => entry.label)).toEqual(['Theater mode', 'Fullscreen', 'Show or hide this list'])
  })
})
