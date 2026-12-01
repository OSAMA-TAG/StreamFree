import { describe, it, expect, beforeEach } from 'vitest'
import { mapYouTubeError } from './adapters/youtubeAdapter'
import { mapVimeoError } from './adapters/vimeoAdapter'
import { mapDailymotionError } from './adapters/dailymotionAdapter'
import { youtubeAdapter } from './adapters/youtubeAdapter'
import { twitchAdapter } from './adapters/twitchAdapter'
import { vimeoAdapter } from './adapters/vimeoAdapter'
import { dailymotionAdapter } from './adapters/dailymotionAdapter'
import { getPlayerAdapter } from './playerRegistry'
import { loadScript, __resetLoaderCacheForTests } from './loaders'

describe('YouTube error mapping', () => {
  it.each([
    [100, 'not-found'],
    [101, 'embed-restricted'],
    [150, 'embed-restricted'],
    [5, 'unavailable'],
    [2, 'unknown'],
    [999, 'unknown'],
  ])('maps code %i to %s', (code, expected) => {
    expect(mapYouTubeError(code).code).toBe(expected)
  })

  it('always returns a non-empty user message', () => {
    expect(mapYouTubeError(101).message.length).toBeGreaterThan(0)
  })
})

describe('Vimeo error mapping', () => {
  it.each([
    ['PasswordError', 'embed-restricted'],
    ['PrivacyError', 'embed-restricted'],
    ['NotFoundError', 'not-found'],
    ['TooManyRequestsError', 'unavailable'],
    ['SomethingNew', 'unknown'],
    [undefined, 'unknown'],
  ])('maps %s to %s', (name, expected) => {
    expect(mapVimeoError(name).code).toBe(expected)
  })
})

describe('Dailymotion error mapping', () => {
  it.each([
    [404, 'not-found'],
    [403, 'embed-restricted'],
    [undefined, 'unknown'],
  ])('maps %s to %s', (code, expected) => {
    expect(mapDailymotionError(code).code).toBe(expected)
  })
})

describe('provider capability contract', () => {
  it('never offers a volume slider where the SDK lacks a volume API', () => {
    expect(twitchAdapter.capabilities.volume).toBe(false)
    expect(vimeoAdapter.capabilities.volume).toBe(false)
    expect(dailymotionAdapter.capabilities.volume).toBe(false)
  })

  it('offers fullscreen for every provider through the player container', () => {
    expect(youtubeAdapter.capabilities.fullscreen).toBe(true)
    expect(vimeoAdapter.capabilities.fullscreen).toBe(true)
    expect(twitchAdapter.capabilities.fullscreen).toBe(true)
    expect(dailymotionAdapter.capabilities.fullscreen).toBe(true)
  })

  it('has an adapter registered for every supported provider', () => {
    for (const id of ['youtube', 'twitch', 'vimeo', 'dailymotion'] as const) {
      expect(getPlayerAdapter(id)?.provider).toBe(id)
    }
    expect(getPlayerAdapter('unknown')).toBeUndefined()
  })
})

describe('loadScript', () => {
  beforeEach(() => {
    __resetLoaderCacheForTests()
    document.head.innerHTML = ''
  })

  it('resolves immediately when the global already exists', async () => {
    await expect(loadScript('https://example.invalid/a.js', () => true)).resolves.toBeUndefined()
    expect(document.querySelectorAll('script').length).toBe(0)
  })

  it('injects a script only once for concurrent callers', () => {
    const src = 'https://example.invalid/once.js'
    void loadScript(src, () => false).catch(() => {})
    void loadScript(src, () => false).catch(() => {})
    expect(document.querySelectorAll(`script[src="${src}"]`).length).toBe(1)
  })

  it('rejects and allows retry when the script fails to load', async () => {
    const src = 'https://example.invalid/fail.js'
    const first = loadScript(src, () => false)
    document.querySelector<HTMLScriptElement>(`script[src="${src}"]`)?.onerror?.(new Event('error'))
    await expect(first).rejects.toThrow('Failed to load SDK')
    // A failed load must not be cached, so a retry injects a fresh script tag.
    void loadScript(src, () => false).catch(() => {})
    expect(document.querySelectorAll(`script[src="${src}"]`).length).toBe(1)
  })
})
