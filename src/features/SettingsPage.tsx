import { useRef, useSyncExternalStore } from 'react'
import { Moon, Sun, ShieldCheck, Database, Palette, SlidersHorizontal, Download, Upload, Trash2, RotateCcw, AlertTriangle } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { usePersonalStore } from '../personal/usePersonalStore'
import type { Preferences } from '../personal/types'
import { buildExportText, parseImportText, MAX_IMPORT_CHARS, type ExportableData } from '../personal/dataTransfer'
import { getStorageStatus, subscribeStorageStatus } from '../storage/safeStorage'
import { notify } from '../lib/toast'

const PREFERENCE_COPY: Record<keyof Preferences, { label: string; hint: string }> = {
  resumePlayback: {
    label: 'Resume playback',
    hint: 'Remember where you stopped in supported on-demand videos. Turn off to stop saving positions.',
  },
  autoAdvanceQueue: {
    label: 'Play next in queue',
    hint: 'Start the next queued stream automatically when the current one finishes.',
  },
  recordHistory: {
    label: 'Record watch history',
    hint: 'Keep a list of streams you open. Turn off to stop adding new entries.',
  },
  theaterMode: {
    label: 'Theater mode',
    hint: 'Open watch pages with a wider player and fewer side panels.',
  },
}

function readAllData(): ExportableData {
  const app = useAppStore.getState()
  const personal = usePersonalStore.getState()
  return {
    history: app.history,
    favorites: app.favorites,
    theme: app.theme,
    playlists: personal.playlists,
    queue: personal.queue,
    progress: personal.progress,
    preferences: personal.preferences,
    searchHistory: personal.searchHistory,
  }
}

export function SettingsPage() {
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)
  const preferences = usePersonalStore((state) => state.preferences)
  const setPreference = usePersonalStore((state) => state.setPreference)
  const counts = {
    history: useAppStore((state) => state.history.length),
    favorites: useAppStore((state) => state.favorites.length),
    playlists: usePersonalStore((state) => state.playlists.length),
    queue: usePersonalStore((state) => state.queue.length),
    positions: usePersonalStore((state) => state.progress.length),
    searches: usePersonalStore((state) => state.searchHistory.length),
  }
  const storage = useSyncExternalStore(subscribeStorageStatus, getStorageStatus, getStorageStatus)
  const fileInput = useRef<HTMLInputElement | null>(null)

  const confirmThen = (question: string, action: () => void, success: string) => {
    if (!window.confirm(question)) return
    action()
    notify(success, 'success')
  }

  function exportData() {
    const text = buildExportText(readAllData())
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `streamfree-backup-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
    notify('Backup downloaded. It contains your history, favorites, playlists and preferences.', 'success')
  }

  async function importData(file: File) {
    if (file.size > MAX_IMPORT_CHARS) {
      notify('This file is too large to be a StreamFree export.', 'error')
      return
    }
    const outcome = parseImportText(await file.text())
    if (!outcome.ok) {
      notify(outcome.error, 'error')
      return
    }
    if (!window.confirm('Replace your current StreamFree data on this device with this backup? This cannot be undone.')) return
    useAppStore.getState().replaceHistoryAndFavorites({
      history: outcome.data.history,
      favorites: outcome.data.favorites,
      theme: outcome.data.theme,
    })
    usePersonalStore.getState().replaceData({
      playlists: outcome.data.playlists,
      queue: outcome.data.queue,
      progress: outcome.data.progress,
      preferences: outcome.data.preferences,
      searchHistory: outcome.data.searchHistory,
    })
    const skipped = outcome.dropped > 0 ? ` ${outcome.dropped} invalid or duplicate ${outcome.dropped === 1 ? 'entry was' : 'entries were'} skipped.` : ''
    notify(`Backup imported.${skipped}`, 'success')
  }

  return <div className="page settings-page">
    <div className="page-intro"><div className="section-kicker">MAKE IT YOURS</div><h1>Settings</h1><p>A few small touches to make StreamFree feel like your space. Everything here stays on this device.</p></div>

    <section className="settings-group">
      <div className="settings-group-title"><Palette size={18} /><div><strong>Appearance</strong><span>Choose how StreamFree looks.</span></div></div>
      <div className="setting-row"><div className="setting-copy"><strong>Color theme</strong><span>Switch between dark and light mode.</span></div><div className="segmented"><button className={theme === 'dark' ? 'selected' : ''} onClick={() => setTheme('dark')}><Moon size={15} /> Dark</button><button className={theme === 'light' ? 'selected' : ''} onClick={() => setTheme('light')}><Sun size={15} /> Light</button></div></div>
    </section>

    <section className="settings-group">
      <div className="settings-group-title"><SlidersHorizontal size={18} /><div><strong>Playback & personalization</strong><span>Choose what StreamFree remembers and how it plays.</span></div></div>
      {(Object.keys(PREFERENCE_COPY) as (keyof Preferences)[]).map((key) => (
        <div className="setting-row" key={key}>
          <div className="setting-copy"><strong id={`pref-${key}`}>{PREFERENCE_COPY[key].label}</strong><span>{PREFERENCE_COPY[key].hint}</span></div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences[key]}
            aria-labelledby={`pref-${key}`}
            className={`toggle ${preferences[key] ? 'is-on' : ''}`}
            onClick={() => setPreference(key, !preferences[key])}
          >
            <span className="toggle-knob" />
          </button>
        </div>
      ))}
    </section>

    <section className="settings-group">
      <div className="settings-group-title"><Database size={18} /><div><strong>Local data</strong><span>Stored in this browser only. Nothing is sent to StreamFree servers.</span></div></div>
      <div className="setting-row">
        <div className="setting-copy"><strong>Browser storage</strong><span>{storage.ok ? 'Changes are being saved on this device.' : storage.reason}</span></div>
        <span className={`status-badge ${storage.ok ? '' : 'is-warning'}`}><span className="status-dot" /> {storage.ok ? 'ACTIVE' : 'CHECK'}</span>
      </div>
      <div className="data-counts" aria-label="Stored data counts">
        <span>{counts.history} history</span><span>{counts.favorites} favorites</span><span>{counts.playlists} playlists</span><span>{counts.queue} queued</span><span>{counts.positions} saved positions</span><span>{counts.searches} recent searches</span>
      </div>
      <div className="data-actions">
        <button type="button" className="outline-button" onClick={() => confirmThen('Clear all watch history on this device?', () => useAppStore.getState().clearHistory(), 'Watch history cleared.')}><Trash2 size={14} /> Clear history</button>
        <button type="button" className="outline-button" onClick={() => confirmThen('Remove all favorites on this device?', () => useAppStore.getState().clearFavorites(), 'Favorites cleared.')}><Trash2 size={14} /> Clear favorites</button>
        <button type="button" className="outline-button" onClick={() => confirmThen('Delete all playlists on this device?', () => usePersonalStore.getState().clearPlaylists(), 'Playlists deleted.')}><Trash2 size={14} /> Clear playlists</button>
        <button type="button" className="outline-button" onClick={() => confirmThen('Clear your playback queue?', () => usePersonalStore.getState().clearQueue(), 'Queue cleared.')}><Trash2 size={14} /> Clear queue</button>
        <button type="button" className="outline-button" onClick={() => confirmThen('Forget all saved playback positions?', () => usePersonalStore.getState().clearAllProgress(), 'Saved positions cleared.')}><Trash2 size={14} /> Clear saved positions</button>
        <button type="button" className="outline-button" onClick={() => confirmThen('Clear your recent searches?', () => usePersonalStore.getState().clearSearchHistory(), 'Search history cleared.')}><Trash2 size={14} /> Clear searches</button>
        <button type="button" className="outline-button" onClick={() => confirmThen('Reset preferences to their defaults?', () => usePersonalStore.getState().resetPreferences(), 'Preferences reset.')}><RotateCcw size={14} /> Reset preferences</button>
      </div>

      <div className="backup-block">
        <div className="setting-copy"><strong>Backup & restore</strong><span>Save a file you keep yourself, or restore one. Imports are checked before anything changes.</span></div>
        <div className="data-actions">
          <button type="button" className="outline-button" onClick={exportData}><Download size={14} /> Export data</button>
          <button type="button" className="outline-button" onClick={() => fileInput.current?.click()}><Upload size={14} /> Import data</button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            aria-label="Choose a StreamFree backup file"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void importData(file)
            }}
          />
        </div>
      </div>

      <div className="danger-zone">
        <div className="setting-copy"><strong><AlertTriangle size={14} /> Delete everything</strong><span>Removes all history, favorites, playlists, queue, saved positions, preferences and appearance settings from this browser.</span></div>
        <button type="button" className="outline-button danger-button" onClick={() => confirmThen(
          'Delete all StreamFree data on this device? Export a backup first if you want to keep it. This cannot be undone.',
          () => {
            useAppStore.getState().clearHistory()
            useAppStore.getState().clearFavorites()
            useAppStore.getState().resetAppearance()
            usePersonalStore.getState().clearEverything()
          },
          'All local StreamFree data was deleted.',
        )}><Trash2 size={14} /> Delete all local data</button>
      </div>
    </section>

    <section className="settings-group">
      <div className="settings-group-title"><ShieldCheck size={18} /><div><strong>Privacy & playback</strong><span>Understand how supported streams work.</span></div></div>
      <p className="settings-note">StreamFree uses provider-approved playback integrations. Availability, ads, player branding and controls are determined by each streaming provider and content owner. StreamFree does not remove ads or bypass access restrictions. No account is required, and your personal data is never sent to StreamFree servers.</p>
    </section>
  </div>
}
