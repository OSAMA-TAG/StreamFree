import { loadScript } from '../loaders'
import type { MountOptions, PlayerAdapter, PlayerHandle } from '../types'

/* Minimal typing for the official Twitch embed API. https://dev.twitch.tv/docs/embed/video-and-clips/ */
interface TwitchPlayer {
  play: () => void
  pause: () => void
  setMuted: (muted: boolean) => void
  getMuted: () => boolean
  addEventListener: (event: string, cb: () => void) => void
  removeEventListener?: (event: string, cb: () => void) => void
  destroy?: () => void
}
interface TwitchNamespace {
  Player: new (
    el: HTMLElement | string,
    options: { width: string | number; height: string | number; channel?: string; video?: string; collection?: string; parent: string[]; autoplay?: boolean; muted?: boolean },
  ) => TwitchPlayer
  Player_EVENTS?: { READY: string; PLAY: string; PAUSE: string; ENDED: string; OFFLINE: string; ONLINE: string }
}

declare global {
  interface Window {
    Twitch?: { Embed?: unknown; Player?: TwitchNamespace['Player']; Player_EVENTS?: TwitchNamespace['Player_EVENTS'] }
  }
}

const SDK_URL = 'https://player.twitch.tv/js/embed/v1.js'

const isTwitchReady = () => Boolean(window.Twitch?.Player)

export const twitchAdapter: PlayerAdapter = {
  provider: 'twitch',
  // Twitch's documented embed does not expose a reliable programmatic volume control for live
  // channels, so we only offer play/pause and mute, and no custom volume slider.
  capabilities: { playPause: true, volume: false, fullscreen: true, muteControl: true, resume: false, speed: false, seek: false },
  mount: async (options: MountOptions): Promise<PlayerHandle> => {
    const { container, media, parentHost, onStatus, signal } = options
    onStatus({ status: 'loading', error: null })

    if (!parentHost) {
      throw Object.assign(new Error('Twitch requires a parent domain.'), { code: 'unavailable' })
    }

    await loadScript(SDK_URL, isTwitchReady)
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')

    const Player = window.Twitch!.Player!
    const events = window.Twitch!.Player_EVENTS
    const host = document.createElement('div')
    host.className = 'provider-host'
    container.appendChild(host)

    // Twitch needs the exact hostname the embed is served from. Passing the page host is the documented approach.
    const target: { channel?: string; video?: string; collection?: string } = {}
    if (media.kind === 'live') target.channel = media.mediaId
    else if (media.kind === 'video') target.video = `v${media.mediaId}`
    else if (media.kind === 'clip') target.video = media.mediaId

    let destroyed = false
    const player = new Player(host, {
      width: '100%',
      height: '100%',
      ...target,
      parent: [parentHost],
      autoplay: false,
    })

    const onReady = () => {
      if (!destroyed) onStatus({ status: 'ready', muted: player.getMuted(), error: null })
    }
    const onPlay = () => { if (!destroyed) onStatus({ status: 'playing' }) }
    const onPause = () => { if (!destroyed) onStatus({ status: 'paused' }) }
    const onEnded = () => { if (!destroyed) onStatus({ status: 'ended' }) }
    const onOffline = () => {
      if (!destroyed) onStatus({ status: 'error', error: { code: 'unavailable', message: 'This Twitch channel is offline.' } })
    }

    const ev = events ?? { READY: 'ready', PLAY: 'play', PAUSE: 'pause', ENDED: 'ended', OFFLINE: 'offline', ONLINE: 'online' }
    player.addEventListener(ev.READY, onReady)
    player.addEventListener(ev.PLAY, onPlay)
    player.addEventListener(ev.PAUSE, onPause)
    player.addEventListener(ev.ENDED, onEnded)
    player.addEventListener(ev.OFFLINE, onOffline)

    return {
      play: () => { if (!destroyed) player.play() },
      pause: () => { if (!destroyed) player.pause() },
      toggleMute: () => {
        if (destroyed) return
        player.setMuted(!player.getMuted())
        onStatus({ muted: player.getMuted() })
      },
      // Fullscreen is not offered for Twitch; the embed's own control handles it.
      requestFullscreen: () => { /* intentionally unsupported */ },
      setRate: () => { /* Not offered: this provider has no documented playback rate API here. */ },
      seekBy: () => { /* Not offered: no documented seek API for this embed. */ },
      destroy: () => {
        if (destroyed) return
        destroyed = true
        player.removeEventListener?.(ev.READY, onReady)
        player.removeEventListener?.(ev.PLAY, onPlay)
        player.removeEventListener?.(ev.PAUSE, onPause)
        player.removeEventListener?.(ev.ENDED, onEnded)
        player.removeEventListener?.(ev.OFFLINE, onOffline)
        player.destroy?.()
        host.remove()
      },
    }
  },
}
