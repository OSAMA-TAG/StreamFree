import { useEffect, useState } from 'react'
import { ExternalLink, Heart, Play, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { SavedMedia } from '../types/media'
import { useAppStore } from '../store/useAppStore'
import { fetchMediaMetadata } from '../discovery/metadata'
import { notify } from '../lib/toast'

interface Props { item: SavedMedia; onRemove?: () => void; resolveMetadata?: boolean }

let hasNotifiedMetadataFailure = false

function isFallbackTitle(item: SavedMedia): boolean {
  return [
    `${item.providerLabel} video`,
    `${item.providerLabel} stream`,
    `${item.providerLabel} live stream`,
    `${item.providerLabel} ${item.kind}`,
  ].includes(item.title)
}

export function MediaRow({ item, onRemove, resolveMetadata = false }: Props) {
  const navigate = useNavigate()
  const [title, setTitle] = useState(item.title)
  const favorites = useAppStore((state) => state.favorites)
  const toggleFavorite = useAppStore((state) => state.toggleFavorite)
  const favorite = favorites.some((entry) => entry.canonicalUrl === item.canonicalUrl)
  const thumbnailUrl = item.thumbnailUrl ?? (item.provider === 'youtube'
    ? `https://i.ytimg.com/vi/${encodeURIComponent(item.mediaId)}/hqdefault.jpg`
    : null)

  useEffect(() => {
    setTitle(item.title)
    if (!resolveMetadata || !isFallbackTitle(item)) return

    let active = true
    void fetchMediaMetadata(item).then((outcome) => {
      if (!active) return
      if (!outcome.ok) {
        if (!hasNotifiedMetadataFailure) {
          hasNotifiedMetadataFailure = true
          notify(outcome.error, 'error')
        }
        return
      }

      const resolvedTitle = isFallbackTitle(item) ? outcome.metadata.title : item.title
      setTitle(resolvedTitle)
      useAppStore.getState().updateHistoryMetadata(item.canonicalUrl, {
        title: resolvedTitle,
        ...(outcome.metadata.thumbnailUrl ? { thumbnailUrl: outcome.metadata.thumbnailUrl } : {}),
      })
    })
    return () => { active = false }
  }, [item.canonicalUrl, item.kind, item.mediaId, item.provider, item.providerLabel, item.title, resolveMetadata])

  return (
    <div className="media-row">
      <div className={`media-thumb thumb-${item.provider}`}>
        <Play className="media-thumb-play" size={18} fill="currentColor" />
        {thumbnailUrl && (
          <img
            src={thumbnailUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(event) => { event.currentTarget.style.display = 'none' }}
          />
        )}
        {item.kind === 'live' && <span className="thumb-live">LIVE</span>}
      </div>
      <div className="media-info">
        <strong>{title}</strong>
        <span>{item.providerLabel} <i>·</i> {new Date(item.savedAt).toLocaleDateString()}</span>
      </div>
      <div className="media-actions">
        <button className={`icon-button small ${favorite ? 'favorited' : ''}`} onClick={() => toggleFavorite(item)} aria-label="Toggle favorite"><Heart size={16} fill={favorite ? 'currentColor' : 'none'} /></button>
        <button className="icon-button small" onClick={() => navigate(`/watch?url=${encodeURIComponent(item.canonicalUrl)}`)} aria-label="Open stream"><ExternalLink size={16} /></button>
        {onRemove && <button className="icon-button small danger-hover" onClick={onRemove} aria-label="Remove"><Trash2 size={16} /></button>}
      </div>
    </div>
  )
}
