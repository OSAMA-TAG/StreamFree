import { PLAYBACK_RATES, type PlaybackRate } from './types'

/**
 * Keyboard shortcut rules. Pure functions so every mapping and guard can be unit tested.
 */

export type ShortcutAction =
  | { type: 'toggle-play' }
  | { type: 'toggle-mute' }
  | { type: 'fullscreen' }
  | { type: 'theater' }
  | { type: 'seek'; seconds: number }
  | { type: 'rate'; direction: 1 | -1 }
  | { type: 'help' }

export interface KeyInput {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  /** True when focus is on a control that already uses these keys (buttons, fields, selects). */
  interactiveTarget: boolean
}

export interface ShortcutSupport {
  playPause: boolean
  muteControl: boolean
  seek: boolean
  speed: boolean
}

export function resolveShortcut(input: KeyInput, support: ShortcutSupport): ShortcutAction | null {
  // Leave browser and OS combinations alone.
  if (input.ctrlKey || input.metaKey || input.altKey) return null

  // Space and Enter activate focused controls, so they are only ours when nothing else has focus.
  if (input.key === ' ' || input.key === 'Enter') {
    if (input.interactiveTarget || input.key === 'Enter') return null
    return support.playPause ? { type: 'toggle-play' } : null
  }
  if (input.interactiveTarget) return null

  const key = input.key.length === 1 ? input.key.toLowerCase() : input.key
  switch (key) {
    case 'k':
      return support.playPause ? { type: 'toggle-play' } : null
    case 'm':
      return support.muteControl ? { type: 'toggle-mute' } : null
    case 'f':
      return { type: 'fullscreen' }
    case 't':
      return { type: 'theater' }
    case 'ArrowLeft':
      return support.seek ? { type: 'seek', seconds: -5 } : null
    case 'ArrowRight':
      return support.seek ? { type: 'seek', seconds: 5 } : null
    case 'j':
      return support.seek ? { type: 'seek', seconds: -10 } : null
    case 'l':
      return support.seek ? { type: 'seek', seconds: 10 } : null
    case ',':
    case '<':
      return support.speed ? { type: 'rate', direction: -1 } : null
    case '.':
    case '>':
      return support.speed ? { type: 'rate', direction: 1 } : null
    case '?':
      return { type: 'help' }
    default:
      return null
  }
}

/** Next speed in the supported list, clamped at either end. */
export function nextRate(current: number, direction: 1 | -1): PlaybackRate {
  let index = 0
  let best = Infinity
  PLAYBACK_RATES.forEach((rate, i) => {
    const distance = Math.abs(rate - current)
    if (distance < best) {
      best = distance
      index = i
    }
  })
  const target = Math.min(PLAYBACK_RATES.length - 1, Math.max(0, index + direction))
  return PLAYBACK_RATES[target]
}

export interface ShortcutEntry {
  keys: string
  label: string
  needs?: keyof ShortcutSupport
}

/** Shortcut reference shown to the user. Entries needing a missing capability are hidden for that provider. */
export const SHORTCUT_REFERENCE: readonly ShortcutEntry[] = [
  { keys: 'K or Space', label: 'Play or pause', needs: 'playPause' },
  { keys: 'J / L', label: 'Back or forward 10 seconds', needs: 'seek' },
  { keys: '← / →', label: 'Back or forward 5 seconds', needs: 'seek' },
  { keys: 'M', label: 'Mute or unmute', needs: 'muteControl' },
  { keys: '< / >', label: 'Slower or faster playback', needs: 'speed' },
  { keys: 'T', label: 'Theater mode' },
  { keys: 'F', label: 'Fullscreen' },
  { keys: '?', label: 'Show or hide this list' },
]
