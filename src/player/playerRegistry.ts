import type { ProviderId } from '../types/media'
import type { PlayerAdapter } from './types'
import { youtubeAdapter } from './adapters/youtubeAdapter'
import { twitchAdapter } from './adapters/twitchAdapter'
import { vimeoAdapter } from './adapters/vimeoAdapter'
import { dailymotionAdapter } from './adapters/dailymotionAdapter'

const playerAdapters: Partial<Record<ProviderId, PlayerAdapter>> = {
  youtube: youtubeAdapter,
  twitch: twitchAdapter,
  vimeo: vimeoAdapter,
  dailymotion: dailymotionAdapter,
}

export function getPlayerAdapter(provider: ProviderId): PlayerAdapter | undefined {
  return playerAdapters[provider]
}
