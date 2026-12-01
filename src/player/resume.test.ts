import { describe, it, expect, beforeEach, vi } from 'vitest'
import { youtubeAdapter } from './adapters/youtubeAdapter'
import { parseMediaUrl } from '../lib/parseMediaUrl'
import type { MountOptions } from './types'

/** A fake of the YouTube IFrame player that records the config it was created with. */
let lastConfig: { playerVars: Record<string, string | number> } | null = null
let position = 42
const fakeYT = {
  PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 },
  Player: class {
    constructor(_el: HTMLElement, config: { playerVars: Record<string, string | number> }) {
      lastConfig = config
    }
    getCurrentTime() { return position }
    getDuration() { return 300 }
    isMuted() { return false }
    playVideo() {}
    pauseVideo() {}
    mute() {}
    unMute() {}
    destroy() {}
    getIframe() { return document.createElement('iframe') }
  },
}

function options(url: string, overrides: Partial<MountOptions> = {}): MountOptions {
  const media = parseMediaUrl(url)!
  return {
    container: document.body.appendChild(document.createElement('div')),
    media,
    parentHost: 'localhost',
    onStatus: vi.fn(),
    signal: new AbortController().signal,
    ...overrides,
  }
}

describe('YouTube resume', () => {
  beforeEach(() => {
    lastConfig = null
    position = 42
    ;(window as unknown as { YT: unknown }).YT = fakeYT
    document.body.innerHTML = ''
  })

  it('advertises resume support', () => {
    expect(youtubeAdapter.capabilities.resume).toBe(true)
  })

  it('starts at the saved position using the documented start parameter', async () => {
    await youtubeAdapter.mount(options('https://www.youtube.com/watch?v=dQw4w9WgXcQ', { startAt: 42.7 }))
    expect(lastConfig?.playerVars.start).toBe(42)
  })

  it('does not set a start parameter when there is no saved position', async () => {
    await youtubeAdapter.mount(options('https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
    expect(lastConfig?.playerVars).not.toHaveProperty('start')
  })

  it('never applies a start position to live streams', async () => {
    await youtubeAdapter.mount(options('https://www.youtube.com/live/dQw4w9WgXcQ', { startAt: 100 }))
    expect(lastConfig?.playerVars).not.toHaveProperty('start')
  })

  it('reports the final position when destroyed so it can be saved', async () => {
    const onProgress = vi.fn()
    const handle = await youtubeAdapter.mount(options('https://www.youtube.com/watch?v=dQw4w9WgXcQ', { onProgress }))
    handle.destroy()
    expect(onProgress).toHaveBeenCalledWith({ position: 42, duration: 300 })
  })
})
