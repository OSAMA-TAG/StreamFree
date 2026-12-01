import { loadScript } from '../loaders'
import { normaliseRate } from '../types'
import type { MountOptions, PlayerAdapter, PlayerErrorCode, PlayerHandle } from '../types'

/* Minimal typing for the official YouTube IFrame Player API surface we use.
   https://developers.google.com/youtube/iframe_api_reference */
interface YTPlayer {
  playVideo: () => void
  pauseVideo: () => void
  mute: () => void
  unMute: () => void
  isMuted: () => boolean
  destroy: () => void
  getIframe: () => HTMLIFrameElement
  getCurrentTime: () => number
  getDuration: () => number
  getPlaybackRate: () => number
  setPlaybackRate: (rate: number) => void
  seekTo: (seconds: number, allowSeekAhead: boolean) => void
}
interface YTPlayerEvent { data: number; target: YTPlayer }
interface YTNamespace {
  Player: new (
    el: HTMLElement,
    config: {
      videoId: string
      width?: string
      height?: string
      playerVars?: Record<string, string | number>
      events: {
        onReady: (e: YTPlayerEvent) => void
        onStateChange: (e: YTPlayerEvent) => void
        onError: (e: { data: number }) => void
        onPlaybackRateChange: (e: { data: number }) => void
      }
    },
  ) => YTPlayer
  PlayerState: { ENDED: number; PLAYING: number; PAUSED: number; BUFFERING: number }
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

const SDK_URL = 'https://www.youtube.com/iframe_api'

/** How often playback position is reported while the video is playing. */
const PROGRESS_TICK_MS = 2000

/** Official error codes: https://developers.google.com/youtube/iframe_api_reference#onError */
export function mapYouTubeError(code: number): { code: PlayerErrorCode; message: string } {
  switch (code) {
    case 2:
      return { code: 'unknown', message: 'This YouTube link has an invalid video ID.' }
    case 5:
      return { code: 'unavailable', message: 'This video cannot be played in the embedded player.' }
    case 100:
      return { code: 'not-found', message: 'This video was removed or is private.' }
    case 101:
    case 150:
      return { code: 'embed-restricted', message: 'The owner has disabled embedded playback for this video.' }
    default:
      return { code: 'unknown', message: 'YouTube reported an unexpected playback error.' }
  }
}

function ensureYouTubeReady(): Promise<YTNamespace> {
  return new Promise<YTNamespace>((resolve, reject) => {
    if (window.YT?.Player) {
      resolve(window.YT)
      return
    }
    // The IFrame API calls this global once it has initialised.
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      if (window.YT?.Player) resolve(window.YT)
      else reject(new Error('YouTube API initialised without Player'))
    }
    loadScript(SDK_URL, () => Boolean(window.YT?.Player)).catch(reject)
  })
}

export const youtubeAdapter: PlayerAdapter = {
  provider: 'youtube',
  capabilities: {
    playPause: true,
    volume: true,
    fullscreen: true,
    muteControl: true,
    resume: true,
    speed: true,
    seek: true,
  },
  mount: async (options: MountOptions): Promise<PlayerHandle> => {
    const { container, media, onStatus, onProgress, startAt, signal } = options
    onStatus({ status: 'loading', error: null, buffering: false })
    const YT = await ensureYouTubeReady()
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')

    // The IFrame API replaces the element it is given, so mount into a fresh child node.
    const host = document.createElement('div')
    host.className = 'provider-host'
    container.appendChild(host)

    const isLive = media.kind === 'live'
    const resumeFrom = !isLive && typeof startAt === 'number' && startAt > 0 ? Math.floor(startAt) : 0

    let destroyed = false
    let ticker: number | undefined

    const report = () => {
      if (destroyed || !onProgress || isLive) return
      const duration = player.getDuration()
      onProgress({
        position: player.getCurrentTime(),
        duration: Number.isFinite(duration) ? duration : 0,
      })
    }
    const stopTicker = () => {
      if (ticker !== undefined) {
        window.clearInterval(ticker)
        ticker = undefined
      }
    }

    const player = new YT.Player(host, {
      videoId: media.mediaId,
      width: '100%',
      height: '100%',
      playerVars: {
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        // Documented `start` parameter: begin playback at this many seconds.
        ...(resumeFrom > 0 ? { start: resumeFrom } : {}),
      },
      events: {
        onReady: () => {
          if (destroyed) return
          onStatus({ status: 'ready', muted: player.isMuted(), error: null, rate: normaliseRate(player.getPlaybackRate()) })
        },
        onStateChange: (e) => {
          if (destroyed) return
          switch (e.data) {
            case YT.PlayerState.PLAYING:
              onStatus({ status: 'playing', buffering: false })
              stopTicker()
              if (onProgress && !isLive) ticker = window.setInterval(report, PROGRESS_TICK_MS)
              break
            case YT.PlayerState.PAUSED:
              stopTicker()
              report()
              onStatus({ status: 'paused', buffering: false })
              break
            case YT.PlayerState.ENDED:
              stopTicker()
              onStatus({ status: 'ended', buffering: false })
              break
            case YT.PlayerState.BUFFERING:
              // Buffering is reported separately so controls stay usable while data loads.
              onStatus({ buffering: true })
              break
          }
        },
        onPlaybackRateChange: (e) => {
          if (!destroyed) onStatus({ rate: normaliseRate(e.data) })
        },
        onError: (e) => {
          if (destroyed) return
          stopTicker()
          onStatus({ status: 'error', error: mapYouTubeError(e.data), buffering: false })
        },
      },
    })

    const handle: PlayerHandle = {
      play: () => { if (!destroyed) player.playVideo() },
      pause: () => { if (!destroyed) player.pauseVideo() },
      toggleMute: () => {
        if (destroyed) return
        if (player.isMuted()) player.unMute()
        else player.mute()
        onStatus({ muted: player.isMuted() })
      },
      setRate: (rate) => {
        if (!destroyed) player.setPlaybackRate(rate)
      },
      seekBy: (seconds) => {
        if (destroyed || isLive) return
        const duration = player.getDuration()
        const target = player.getCurrentTime() + seconds
        const clamped = duration > 0 ? Math.min(Math.max(0, target), duration) : Math.max(0, target)
        player.seekTo(clamped, true)
      },
      requestFullscreen: () => {
        if (destroyed) return
        void container.requestFullscreen?.()
      },
      destroy: () => {
        if (destroyed) return
        // Save the final position before the player is torn down.
        report()
        stopTicker()
        destroyed = true
        player.destroy()
        host.remove()
      },
    }
    return handle
  },
}

