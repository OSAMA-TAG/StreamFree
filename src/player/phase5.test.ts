import { describe, it, expect, beforeEach, vi } from 'vitest'
import { youtubeAdapter } from './adapters/youtubeAdapter'
import { parseMediaUrl } from '../lib/parseMediaUrl'
import type { MountOptions, PlayerSnapshot } from './types'

/** Fake YouTube player that records calls and lets tests fire state events. */
let events: {
  onStateChange: (e: { data: number }) => void
  onPlaybackRateChange: (e: { data: number }) => void
} | null = null
let calls: string[] = []
let position = 10

class FakePlayer {
  constructor(_el: HTMLElement, config: { events: typeof events }) {
    events = config.events
  }
  getCurrentTime() { return position }
  getDuration() { return 300 }
  getPlaybackRate() { return 1 }
  setPlaybackRate(rate: number) { calls.push(`rate:${rate}`) }
  seekTo(seconds: number) { calls.push(`seek:${seconds}`) }
  isMuted() { return false }
  playVideo() {}
  pauseVideo() {}
  mute() {}
  unMute() {}
  destroy() {}
  getIframe() { return document.createElement('iframe') }
}

const PLAYING = 1
const PAUSED = 2
const BUFFERING = 3

function mountOptions(url: string, onStatus = vi.fn()): MountOptions {
  return {
    container: document.body.appendChild(document.createElement('div')),
    media: parseMediaUrl(url)!,
    parentHost: 'localhost',
    onStatus,
    signal: new AbortController().signal,
  }
}

describe('YouTube playback controls (Phase 5)', () => {
  beforeEach(() => {
    events = null
    calls = []
    position = 10
    document.body.innerHTML = ''
    ;(window as unknown as { YT: unknown }).YT = {
      Player: FakePlayer,
      PlayerState: { ENDED: 0, PLAYING, PAUSED, BUFFERING },
    }
  })

  it('advertises speed and seek support', () => {
    expect(youtubeAdapter.capabilities.speed).toBe(true)
    expect(youtubeAdapter.capabilities.seek).toBe(true)
  })

  it('reports buffering without changing the playback status', async () => {
    const onStatus = vi.fn()
    await youtubeAdapter.mount(mountOptions('https://www.youtube.com/watch?v=dQw4w9WgXcQ', onStatus))
    onStatus.mockClear()
    events!.onStateChange({ data: BUFFERING })
    expect(onStatus).toHaveBeenCalledWith({ buffering: true })
    const patch = onStatus.mock.calls[0][0] as Partial<PlayerSnapshot>
    expect(patch).not.toHaveProperty('status')
  })

  it('clears buffering when playback resumes', async () => {
    const onStatus = vi.fn()
    await youtubeAdapter.mount(mountOptions('https://www.youtube.com/watch?v=dQw4w9WgXcQ', onStatus))
    events!.onStateChange({ data: PLAYING })
    expect(onStatus).toHaveBeenLastCalledWith({ status: 'playing', buffering: false })
  })

  it('applies a playback rate through the documented API', async () => {
    const handle = await youtubeAdapter.mount(mountOptions('https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
    handle.setRate(1.5)
    expect(calls).toContain('rate:1.5')
  })

  it('reports the nearest offered rate when the player changes speed', async () => {
    const onStatus = vi.fn()
    await youtubeAdapter.mount(mountOptions('https://www.youtube.com/watch?v=dQw4w9WgXcQ', onStatus))
    events!.onPlaybackRateChange({ data: 1.3 })
    expect(onStatus).toHaveBeenLastCalledWith({ rate: 1.25 })
  })

  it('seeks relative to the current position and clamps to the video', async () => {
    const handle = await youtubeAdapter.mount(mountOptions('https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
    handle.seekBy(-30)
    expect(calls).toContain('seek:0')
    position = 295
    handle.seekBy(10)
    expect(calls).toContain('seek:300')
  })

  it('does not seek live streams', async () => {
    const handle = await youtubeAdapter.mount(mountOptions('https://www.youtube.com/live/dQw4w9WgXcQ'))
    handle.seekBy(10)
    expect(calls.filter((c) => c.startsWith('seek'))).toEqual([])
  })
})
