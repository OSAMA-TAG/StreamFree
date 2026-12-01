import { loadScript } from '../loaders'
import { normaliseRate } from '../types'
import type { MountOptions, PlayerAdapter, PlayerErrorCode, PlayerHandle } from '../types'

/* Minimal typing for the official Vimeo Player SDK. https://developer.vimeo.com/api/player */
interface VimeoPlayer {
  play: () => Promise<void>
  pause: () => Promise<void>
  getMuted: () => Promise<boolean>
  setMuted: (muted: boolean) => Promise<boolean>
  requestFullscreen: () => Promise<void>
  on: (event: string, cb: (data?: VimeoEventData) => void) => void
  off: (event: string) => void
  destroy: () => Promise<void>
  getCurrentTime: () => Promise<number>
  getDuration: () => Promise<number>
  setCurrentTime: (seconds: number) => Promise<number>
  setPlaybackRate: (rate: number) => Promise<number>
}
interface VimeoEventData {
  name?: string
  message?: string
  seconds?: number
  duration?: number
  playbackRate?: number
}
interface VimeoPlayerCtor {
  new (el: HTMLElement, options: Record<string, string | number | boolean>): VimeoPlayer
}

declare global {
  interface Window {
    Vimeo?: { Player?: VimeoPlayerCtor }
  }
}

const SDK_URL = 'https://player.vimeo.com/api/player.js'
const isVimeoReady = () => Boolean(window.Vimeo?.Player)

/** Maps Vimeo SDK error names to our codes. https://developer.vimeo.com/api/player#error-event */
export function mapVimeoError(name: string | undefined): { code: PlayerErrorCode; message: string } {
  switch (name) {
    case 'PasswordError':
      return { code: 'embed-restricted', message: 'This Vimeo video is password protected.' }
    case 'PrivacyError':
      return { code: 'embed-restricted', message: 'This Vimeo video cannot be embedded due to its privacy settings.' }
    case 'NotFoundError':
      return { code: 'not-found', message: 'This Vimeo video was not found.' }
    case 'TooManyRequestsError':
      return { code: 'unavailable', message: 'Vimeo is rate limiting requests. Please try again shortly.' }
    default:
      return { code: 'unknown', message: 'Vimeo reported a playback error.' }
  }
}


export const vimeoAdapter: PlayerAdapter = {
  provider: 'vimeo',
  capabilities: {
    playPause: true,
    volume: false,
    fullscreen: true,
    muteControl: true,
    resume: true,
    speed: true,
    seek: true,
  },
  mount: async (options: MountOptions): Promise<PlayerHandle> => {
    const { container, media, onStatus, onProgress, startAt, signal } = options
    onStatus({ status: 'loading', error: null, buffering: false })
    await loadScript(SDK_URL, isVimeoReady)
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')

    const Player = window.Vimeo!.Player!
    const host = document.createElement('div')
    host.className = 'provider-host'
    container.appendChild(host)

    const isLive = media.kind === 'live'
    const resumeFrom = !isLive && typeof startAt === 'number' && startAt > 0 ? startAt : 0

    let destroyed = false
    const player = new Player(host, {
      id: Number(media.mediaId),
      width: '100%',
      responsive: true,
      playsinline: true,
      autopause: false,
    })

    const onPlay = () => { if (!destroyed) onStatus({ status: 'playing', buffering: false }) }
    const onPause = () => { if (!destroyed) onStatus({ status: 'paused', buffering: false }) }
    const onEnded = () => { if (!destroyed) onStatus({ status: 'ended', buffering: false }) }
    const onLoaded = () => {
      if (destroyed) return
      onStatus({ status: 'ready', error: null })
      if (resumeFrom > 0) void player.setCurrentTime(resumeFrom).catch(() => {})
    }
    const onTimeUpdate = (data?: VimeoEventData) => {
      if (destroyed || !onProgress || isLive || typeof data?.seconds !== 'number') return
      onProgress({ position: data.seconds, duration: typeof data.duration === 'number' ? data.duration : 0 })
    }
    const onRateChange = (data?: VimeoEventData) => {
      if (!destroyed && typeof data?.playbackRate === 'number') onStatus({ rate: normaliseRate(data.playbackRate) })
    }
    const onBufferStart = () => { if (!destroyed) onStatus({ buffering: true }) }
    const onBufferEnd = () => { if (!destroyed) onStatus({ buffering: false }) }
    const onError = (data?: VimeoEventData) => {
      if (!destroyed) onStatus({ status: 'error', error: mapVimeoError(data?.name), buffering: false })
    }

    player.on('play', onPlay)
    player.on('pause', onPause)
    player.on('ended', onEnded)
    player.on('loaded', onLoaded)
    player.on('timeupdate', onTimeUpdate)
    player.on('playbackratechange', onRateChange)
    player.on('bufferstart', onBufferStart)
    player.on('bufferend', onBufferEnd)
    player.on('error', onError)

    // Read the initial mute state once the player is ready.
    void player.getMuted().then((muted) => { if (!destroyed) onStatus({ muted }) }).catch(() => {})

    return {
      play: () => { if (!destroyed) void player.play().catch(() => {}) },
      pause: () => { if (!destroyed) void player.pause().catch(() => {}) },
      toggleMute: () => {
        if (destroyed) return
        void player.getMuted().then((muted) => player.setMuted(!muted)).then((next) => {
          if (!destroyed) onStatus({ muted: next })
        }).catch(() => {})
      },
      setRate: (rate) => {
        if (!destroyed && !isLive) void player.setPlaybackRate(rate).catch(() => {})
      },
      seekBy: (seconds) => {
        if (destroyed || isLive) return
        void Promise.all([player.getCurrentTime(), player.getDuration()])
          .then(([current, duration]) => {
            const target = Math.max(0, current + seconds)
            return player.setCurrentTime(duration > 0 ? Math.min(target, duration) : target)
          })
          .catch(() => {})
      },
      requestFullscreen: () => { if (!destroyed) void player.requestFullscreen().catch(() => {}) },
      destroy: () => {
        if (destroyed) return
        destroyed = true
        player.off('play')
        player.off('pause')
        player.off('ended')
        player.off('loaded')
        player.off('timeupdate')
        player.off('playbackratechange')
        player.off('bufferstart')
        player.off('bufferend')
        player.off('error')
        void player.destroy().catch(() => {})
        host.remove()
      },
    }
  },
}
