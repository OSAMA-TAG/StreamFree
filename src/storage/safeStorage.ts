/**
 * Storage abstraction for all device-local data.
 * Nothing in StreamFree sends personal data over the network. Every read and write is
 * guarded, so blocked, full or corrupt storage degrades to defaults instead of crashing.
 */

export type StorageStatus = { ok: true } | { ok: false; reason: string }
type StatusListener = (status: StorageStatus) => void

let currentStatus: StorageStatus = { ok: true }
const listeners = new Set<StatusListener>()

function publish(next: StorageStatus) {
  if (JSON.stringify(next) === JSON.stringify(currentStatus)) return
  currentStatus = next
  listeners.forEach((listener) => listener(currentStatus))
}

/** The outcome of the most recent storage operation that failed, or ok when the last one succeeded. */
export function getStorageStatus(): StorageStatus {
  return currentStatus
}

export function subscribeStorageStatus(listener: StatusListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getLocalStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    // Accessing localStorage can throw when the browser blocks storage for this site.
    return null
  }
}

function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException &&
    (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
}

/** Suffix for the copy kept when stored JSON is unreadable, so user data is never silently destroyed. */
export const CORRUPT_BACKUP_SUFFIX = ':corrupt-backup'

/**
 * Implements zustand's StateStorage. The raw string is validated as JSON before it is
 * returned, so a corrupt value never reaches the store's parser.
 */
export const safeStateStorage = {
  getItem(name: string): string | null {
    const store = getLocalStorage()
    if (!store) {
      publish({ ok: false, reason: 'Browser storage is unavailable, so changes will not be kept after this session.' })
      return null
    }
    let raw: string | null
    try {
      raw = store.getItem(name)
    } catch {
      publish({ ok: false, reason: 'Saved data could not be read from browser storage.' })
      return null
    }
    if (raw === null) return null
    try {
      JSON.parse(raw)
      return raw
    } catch {
      try {
        store.setItem(`${name}${CORRUPT_BACKUP_SUFFIX}`, raw)
        store.removeItem(name)
      } catch {
        // Backup is best effort; the reset still proceeds.
      }
      publish({ ok: false, reason: 'Some saved data was unreadable and was reset. A backup copy was kept on this device.' })
      return null
    }
  },

  setItem(name: string, value: string): void {
    const store = getLocalStorage()
    if (!store) {
      publish({ ok: false, reason: 'Browser storage is unavailable, so changes will not be kept after this session.' })
      return
    }
    try {
      store.setItem(name, value)
      publish({ ok: true })
    } catch (error) {
      publish({
        ok: false,
        reason: isQuotaError(error)
          ? 'Browser storage is full. Recent changes may not be saved. Export your data or clear some history.'
          : 'Browser storage could not be written. Recent changes may not be saved.',
      })
    }
  },

  removeItem(name: string): void {
    const store = getLocalStorage()
    try {
      store?.removeItem(name)
    } catch {
      publish({ ok: false, reason: 'Browser storage could not be cleared.' })
    }
  },
}
