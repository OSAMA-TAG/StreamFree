import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle, ExternalLink, Gauge, Keyboard, Loader2, Maximize2, Minimize2,
  Monitor, Pause, Play, RefreshCw, SkipBack, SkipForward, Volume2, VolumeX,
} from 'lucide-react'
import type { ParsedMedia } from '../types/media'
import { PLAYBACK_RATES, type PlaybackRate, type PlayerCapabilities, type PlayerError, type PlayerHandle, type PlayerSnapshot, type PlayerStatus } from '../player/types'
import { getPlayerAdapter } from '../player/playerRegistry'
import { nextRate, resolveShortcut, type ShortcutAction, type ShortcutSupport } from '../player/shortcuts'
import { usePersonalStore } from '../personal/usePersonalStore'
import { shouldResume } from '../personal/logic'
import { LIMITS } from '../personal/types'
import { ShortcutHelp } from './ShortcutHelp'

interface ProviderPlayerProps {
  media: ParsedMedia
  /** Called once when the current video finishes playing. */
  onEnded?: () => void
}

/** Shown after this long without the player becoming ready. Loading is not treated as a failure. */
const SLOW_LOAD_MS = 20000

const NO_CONTROLS: PlayerCapabilities = {
  playPause: false, volume: false, fullscreen: true, muteControl: false, resume: false, speed: false, seek: false,
}

export function ProviderPlayer({ media, onEnded }: ProviderPlayerProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const handleRef = useRef<PlayerHandle | null>(null)
  const onEndedRef = useRef(onEnded)
  const [status, setStatus] = useState<PlayerStatus>('idle')
  const [muted, setMuted] = useState(false)
  const [buffering, setBuffering] = useState(false)
  const [rate, setRate] = useState<PlaybackRate>(1)
  const [error, setError] = useState<PlayerError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [slow, setSlow] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const theater = usePersonalStore((state) => state.preferences.theaterMode)
  const setPreference = usePersonalStore((state) => state.setPreference)

  const adapter = getPlayerAdapter(media.provider)
  // Some mobile browsers (notably iPhone Safari) only allow fullscreen on <video>, so the control is hidden there.
  const fullscreenSupported = typeof document !== 'undefined' && document.fullscreenEnabled === true
  const capabilities = adapter?.capabilities ?? NO_CONTROLS
  const support: ShortcutSupport = {
    playPause: capabilities.playPause,
    muteControl: capabilities.muteControl,
    seek: capabilities.seek,
    speed: capabilities.speed,
  }

  useEffect(() => {
    onEndedRef.current = onEnded
  }, [onEnded])

  // Track real fullscreen state, including when the user exits with Escape.
  useEffect(() => {
    const sync = () => setIsFullscreen(document.fullscreenElement === rootRef.current && rootRef.current !== null)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container || !adapter) return
    const controller = new AbortController()
    let mounted = true

    // Fail fast with a clear message when the browser knows it is offline.
    if (!navigator.onLine) {
      setStatus('error')
      setError({ code: 'network', message: 'You appear to be offline. Reconnect and try again.' })
      return
    }

    // Resume only when the preference is on, the provider supports it, and the saved spot is still worth resuming.
    const personal = usePersonalStore.getState()
    const saved = personal.progress.find((entry) => entry.media.canonicalUrl === media.canonicalUrl)
    const startAt = personal.preferences.resumePlayback &&
      adapter.capabilities.resume &&
      saved && shouldResume(saved.position, saved.duration)
      ? saved.position
      : undefined

    // Progress is saved at most once per interval, and the last known position is saved on unmount.
    let lastSave = 0
    let latest: { position: number; duration: number } | null = null
    const flush = () => {
      if (!latest) return
      usePersonalStore.getState().recordProgress(media, latest.position, latest.duration)
      lastSave = Date.now()
    }
    const onProgress = (progress: { position: number; duration: number }) => {
      if (!mounted) return
      latest = progress
      if (Date.now() - lastSave >= LIMITS.progressSaveIntervalMs) flush()
    }

    // Reset visible state for the new media before mounting.
    setStatus('loading')
    setError(null)
    setMuted(false)
    setBuffering(false)
    setRate(1)
    setSlow(false)
    container.replaceChildren()

    const apply = (patch: Partial<PlayerSnapshot>) => {
      if (!mounted) return
      if (patch.status === 'ended') {
        // A finished video is no longer "in progress", so drop its saved position and notify the owner.
        latest = null
        usePersonalStore.getState().clearProgress(media.canonicalUrl)
      }
      if (patch.status !== undefined) setStatus(patch.status)
      if (patch.muted !== undefined) setMuted(patch.muted)
      if (patch.error !== undefined) setError(patch.error)
      if (patch.buffering !== undefined) setBuffering(patch.buffering)
      if (patch.rate !== undefined) setRate(patch.rate)
      if (patch.status === 'ended') onEndedRef.current?.()
    }

    adapter
      .mount({
        container,
        media,
        parentHost: window.location.hostname,
        onStatus: apply,
        startAt,
        onProgress: adapter.capabilities.resume ? onProgress : undefined,
        signal: controller.signal,
      })
      .then((handle) => {
        if (!mounted || controller.signal.aborted) {
          handle.destroy()
          return
        }
        handleRef.current = handle
      })
      .catch((err: unknown) => {
        if (!mounted) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        const message = err instanceof Error ? err.message : 'The player could not be loaded.'
        setStatus('error')
        setError({ code: 'sdk-load-failed', message })
      })

    return () => {
      // Destroy first so the provider's final position report is still recorded, then save and stop ignoring callbacks.
      handleRef.current?.destroy()
      handleRef.current = null
      flush()
      mounted = false
      controller.abort()
      container.replaceChildren()
    }
  }, [adapter, media, attempt])

  // Show a gentle note if the player is still loading after a long wait.
  useEffect(() => {
    if (status !== 'loading') {
      setSlow(false)
      return
    }
    const timer = window.setTimeout(() => setSlow(true), SLOW_LOAD_MS)
    return () => window.clearTimeout(timer)
  }, [status, attempt])

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    } else {
      void rootRef.current?.requestFullscreen?.().catch(() => {})
    }
  }

  const perform = (action: ShortcutAction) => {
    const handle = handleRef.current
    switch (action.type) {
      case 'toggle-play':
        if (!handle) return
        if (status === 'playing') handle.pause()
        else handle.play()
        return
      case 'toggle-mute':
        handle?.toggleMute()
        return
      case 'fullscreen':
        toggleFullscreen()
        return
      case 'theater':
        setPreference('theaterMode', !theater)
        return
      case 'seek':
        handle?.seekBy(action.seconds)
        return
      case 'rate':
        handle?.setRate(nextRate(rate, action.direction))
        return
      case 'help':
        setShowHelp((open) => !open)
        return
    }
  }

  // Keyboard shortcuts apply while this player is on screen. Typing in fields and focused controls is left alone.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      const target = event.target instanceof HTMLElement ? event.target : null
      const interactiveTarget = Boolean(target?.closest('input, textarea, select, button, a, [contenteditable="true"], [role="slider"]'))
      const action = resolveShortcut({
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        interactiveTarget,
      }, support)
      if (!action) return
      event.preventDefault()
      perform(action)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // perform reads current state through closures, so the listener is rebound when that state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, rate, theater, support.playPause, support.muteControl, support.seek, support.speed])

  const onPlayPause = () => perform({ type: 'toggle-play' })
  const isBusy = status === 'idle' || (status === 'loading' && !slow)
  const isLoadingSlow = status === 'loading' && slow
  const hasError = status === 'error'
  const retry = () => setAttempt((count) => count + 1)

  return (
    <div ref={rootRef} className={`provider-player ${isFullscreen ? 'is-fullscreen' : ''}`} data-status={status}>
      <div className="provider-stage" ref={containerRef} />

      {!adapter && (
        <div className="provider-overlay" role="alert">
          <AlertTriangle size={22} />
          <p>No official player is available for this provider.</p>
        </div>
      )}

      {adapter && isBusy && (
        <div className="provider-overlay" role="status" aria-live="polite">
          <Loader2 size={24} className="spin" />
          <p>Loading {media.providerLabel} player…</p>
        </div>
      )}

      {adapter && isLoadingSlow && (
        <div className="provider-overlay" role="status" aria-live="polite">
          <Loader2 size={24} className="spin" />
          <p className="slow-note">This is taking longer than usual.</p>
          <button type="button" className="outline-button small-button" onClick={retry}><RefreshCw size={13} /> Try again</button>
        </div>
      )}

      {adapter && hasError && error && (
        <div className="provider-overlay is-error" role="alert">
          <AlertTriangle size={22} />
          <strong>Playback unavailable</strong>
          <p>{error.message}</p>
          <div className="error-actions">
            <button type="button" className="outline-button small-button" onClick={retry}><RefreshCw size={13} /> Try again</button>
            <a className="player-external" href={media.canonicalUrl} target="_blank" rel="noreferrer">
              Open on {media.providerLabel} <ExternalLink size={14} />
            </a>
          </div>
        </div>
      )}

      {adapter && !hasError && (
        <div className="provider-controls" role="toolbar" aria-label={`${media.providerLabel} player controls`}>
          {capabilities.playPause && (
            <button type="button" className="icon-button" onClick={onPlayPause} disabled={isBusy}
              aria-label={status === 'playing' ? 'Pause' : 'Play'}>
              {status === 'playing' ? <Pause size={16} /> : <Play size={16} />}
            </button>
          )}
          {capabilities.seek && (
            <>
              <button type="button" className="icon-button" onClick={() => perform({ type: 'seek', seconds: -10 })} disabled={isBusy} aria-label="Back 10 seconds">
                <SkipBack size={16} />
              </button>
              <button type="button" className="icon-button" onClick={() => perform({ type: 'seek', seconds: 10 })} disabled={isBusy} aria-label="Forward 10 seconds">
                <SkipForward size={16} />
              </button>
            </>
          )}
          {capabilities.muteControl && (
            <button type="button" className="icon-button" onClick={() => perform({ type: 'toggle-mute' })} disabled={isBusy}
              aria-label={muted ? 'Unmute' : 'Mute'}>
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          )}
          <span className="provider-status" aria-live="polite">
            {status === 'playing' ? 'Playing' : status === 'paused' ? 'Paused' : status === 'ended' ? 'Ended' : 'Ready'}
          </span>
          {buffering && <span className="buffer-indicator" role="status"><Loader2 size={12} className="spin" /> Buffering</span>}

          <div className="provider-controls-end">
            {capabilities.speed && (
              <label className="speed-control">
                <Gauge size={14} aria-hidden="true" />
                <span className="visually-hidden">Playback speed</span>
                <select
                  value={rate}
                  onChange={(event) => handleRef.current?.setRate(Number(event.target.value) as PlaybackRate)}
                  disabled={isBusy}
                >
                  {PLAYBACK_RATES.map((option) => (
                    <option key={option} value={option}>{option}×</option>
                  ))}
                </select>
              </label>
            )}
            <button type="button" className={`icon-button ${theater ? 'is-active' : ''}`} onClick={() => perform({ type: 'theater' })}
              aria-pressed={theater} aria-label="Theater mode (T)">
              <Monitor size={16} />
            </button>
            <button type="button" className={`icon-button ${showHelp ? 'is-active' : ''}`} onClick={() => perform({ type: 'help' })}
              aria-expanded={showHelp} aria-label="Keyboard shortcuts (?)">
              <Keyboard size={16} />
            </button>
            {(fullscreenSupported || isFullscreen) && (
              <button type="button" className="icon-button" onClick={toggleFullscreen} aria-label={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}>
                {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </button>
            )}
          </div>
        </div>
      )}

      {showHelp && <ShortcutHelp support={support} onClose={() => setShowHelp(false)} />}
    </div>
  )
}
