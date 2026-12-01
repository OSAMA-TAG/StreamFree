import { getProviderAdapter } from './providerAdapters'
import type { ParsedMedia } from '../types/media'

/**
 * Parses supported public share URLs only.
 * It does not confirm that media exists, is public, is live, or is embeddable.
 */
export function parseMediaUrl(value: string): ParsedMedia | null {
  const input = value.trim()
  if (!input || input.length > 2048) return null

  let url: URL
  try {
    // Require an explicit web URL; don't silently prepend a protocol.
    url = new URL(input)
  } catch {
    return null
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (url.username || url.password) return null
  if (url.port && !['80', '443'].includes(url.port)) return null

  const adapter = getProviderAdapter(url)
  if (!adapter) return null

  return adapter.parse(url, input)
}
