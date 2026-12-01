import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { safeStateStorage, getStorageStatus, CORRUPT_BACKUP_SUFFIX } from './safeStorage'

const KEY = 'test-key'

describe('safeStateStorage', () => {
  beforeEach(() => {
    window.localStorage.clear()
    // Reset the module's status to ok with a successful write.
    safeStateStorage.setItem('reset-probe', '1')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('returns null for a missing key without reporting an error', () => {
    expect(safeStateStorage.getItem(KEY)).toBeNull()
    expect(getStorageStatus().ok).toBe(true)
  })

  it('round-trips valid JSON', () => {
    safeStateStorage.setItem(KEY, JSON.stringify({ a: 1 }))
    expect(safeStateStorage.getItem(KEY)).toBe('{"a":1}')
    expect(getStorageStatus().ok).toBe(true)
  })

  it('reports a full-storage error instead of throwing on quota exhaustion', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage full', 'QuotaExceededError')
    })
    expect(() => safeStateStorage.setItem(KEY, '{}')).not.toThrow()
    const status = getStorageStatus()
    expect(status.ok).toBe(false)
    if (!status.ok) expect(status.reason).toMatch(/full/i)
  })

  it('reports a generic write error for other failures', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    safeStateStorage.setItem(KEY, '{}')
    const status = getStorageStatus()
    expect(status.ok).toBe(false)
    if (!status.ok) expect(status.reason).toMatch(/could not be written/i)
  })

  it('resets corrupt JSON to null and keeps a backup copy', () => {
    window.localStorage.setItem(KEY, '{not json')
    expect(safeStateStorage.getItem(KEY)).toBeNull()
    expect(window.localStorage.getItem(KEY)).toBeNull()
    expect(window.localStorage.getItem(`${KEY}${CORRUPT_BACKUP_SUFFIX}`)).toBe('{not json')
    expect(getStorageStatus().ok).toBe(false)
  })

  it('does not throw when removing a key fails', () => {
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => safeStateStorage.removeItem(KEY)).not.toThrow()
  })
})
