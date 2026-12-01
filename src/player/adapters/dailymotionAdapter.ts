import { loadScript } from '../loaders'
import type { MountOptions, PlayerAdapter, PlayerErrorCode, PlayerHandle } from '../types'

/* Minimal typing for the official Dailymotion Player SDK. https://developers.dailymotion.com/player/ */
interface DMPlayer {
  play: () => void
  pause: () => void
  setMuted: (muted: boolean) => void
  muted: boolean
  destroy: () => void
  addEventListener: (event: string, cb: (e?: { type?: string; detail?: { message?: string; code?: number } }) => void) => void
  removeEventListener: (event: string, cb: () => void) => void
}
interface DMNamespace {
  player: (el: HTMLElement, options: Record<string, unknown>) => Promise<DMPlayer> | DMPlayer
}

declare global {
  interface Window {
    dailymotion?: DMNamespace
  }
}

const SDK_URL = 'https://geo.dailymotion.com/libs/player.js'
const isDailymotionReady = () => typeof window.dailymotion?.player === 'function'

export function mapDailymotionError(code: number | undefined): { code: PlayerErrorCode; message: string } {
  // Dailymotion error codes are not fully public; we map only the conditions we can reason about.
  if (code === 404 || code === 1000) {
    return { code: 'not-found', message: 'This Dailymotion video is unavailable or was removed.' }
  }
  if (code === 403 || code === 2000) {
    return { code: 'embed-restricted', message: 'The owner has restricted playback of this video.' }
  }
  return { code: 'unknown', message: 'Dailymotion reported a playback error.' }
}

export const dailymotionAdapter: PlayerAdapter = {
  provider: 'dailymotion',
  capabilities: { playPause: true, volume: false, fullscreen: true, muteControl: true, resume: false, speed: false, seek: false },
  mount: async (options: MountOptions): Promise<PlayerHandle> => {
    const { container, media, onStatus, signal } = options
    onStatus({ status: 'loading', error: null })
    await loadScript(SDK_URL, isDailymotionReady)
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')

    const host = document.createElement('div')
    host.className = 'provider-host'
    container.appendChild(host)

    let destroyed = false
    let player: DMPlayer | null = null

    const onPlay = () => { if (!destroyed) onStatus({ status: 'playing' }) }
    const onPause = () => { if (!destroyed) onStatus({ status: 'paused' }) }
    const onEnd = () => { if (!destroyed) onStatus({ status: 'ended' }) }
    const onReady = () => { if (!destroyed) onStatus({ status: 'ready', error: null }) }
    const onError = (e?: { detail?: { message?: string; code?: number } }) => {
      if (!destroyed) onStatus({ status: 'error', error: mapDailymotionError(e?.detail?.code) })
    }

    const created = await Promise.resolve(window.dailymotion!.player(host, {
      video: media.mediaId,
      width: '100%',
      height: '100%',
      params: { 'ui-logo': false, 'ui-start-screen-info': false },
    }))
    if (destroyed || signal.aborted) {
      created.destroy()
      host.remove()
      throw new DOMException('Aborted', 'AbortError')
    }
    player = created

    player.addEventListener('playing', onPlay)
    player.addEventListener('pause', onPause)
    player.addEventListener('end', onEnd)
    player.addEventListener('apiready', onReady)
    player.addEventListener('error', onError)

    return {
      play: () => { if (!destroyed) player?.play() },
      pause: () => { if (!destroyed) player?.pause() },
      toggleMute: () => {
        if (destroyed || !player) return
        player.setMuted(!player.muted)
        onStatus({ muted: player.muted })
      },
      requestFullscreen: () => { /* intentionally unsupported by the SDK */ },
      setRate: () => { /* Not offered: this provider has no documented playback rate API here. */ },
      seekBy: () => { /* Not offered: no documented seek API for this embed. */ },
      destroy: () => {
        if (destroyed) return
        destroyed = true
        player?.removeEventListener('playing', onPlay)
        player?.removeEventListener('pause', onPause)
        player?.removeEventListener('end', onEnd)
        player?.removeEventListener('apiready', onReady)
        player?.removeEventListener('error', onError)
        player?.destroy()
        host.remove()
      },
    }
  },
}
