import { ExternalLink, Heart, Play, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { SavedMedia } from '../types/media'
import { useAppStore } from '../store/useAppStore'

interface Props { item: SavedMedia; onRemove?: () => void }

export function MediaRow({ item, onRemove }: Props) {
  const navigate = useNavigate()
  const favorites = useAppStore((state) => state.favorites)
  const toggleFavorite = useAppStore((state) => state.toggleFavorite)
  const favorite = favorites.some((entry) => entry.canonicalUrl === item.canonicalUrl)
  return (
    <div className="media-row">
      <div className={`media-thumb thumb-${item.provider}`}>
        <Play size={18} fill="currentColor" />
        {item.kind === 'live' && <span className="thumb-live">LIVE</span>}
      </div>
      <div className="media-info">
        <strong>{item.title}</strong>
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
