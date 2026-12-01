import { providerAdapters } from './providerAdapters'
import type { ProviderId } from '../types/media'

/**
 * Central provider capability registry.
 * Phase 3 adapters will add official player construction and provider SDK lifecycle
 * without changing the URL parser or page components.
 */
export const providerRegistry = {
  getSupportedProviders: () => providerAdapters.map(({ id, label, hosts }) => ({
    id,
    label,
    hosts: [...hosts],
  })),
  isSupported: (provider: ProviderId) => providerAdapters.some((adapter) => adapter.id === provider),
}
