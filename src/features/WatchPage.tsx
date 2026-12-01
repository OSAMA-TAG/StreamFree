import { useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { ArrowLeft, ExternalLink, Heart, Info, MonitorPlay, RadioTower } from 'lucide-react'
import { parseMediaUrl } from '../lib/parseMediaUrl'
import { parseDirectMediaUrl } from '../lib/parseDirectMediaUrl'
import { useAppStore } from '../store/useAppStore'
import { usePersonalStore } from '../personal/usePersonalStore'
import { recordOpenedMedia, watchPath } from '../personal/recordOpened'
import { ProviderPlayer } from '../components/ProviderPlayer'
import { PersonalActions, toSavedMedia } from '../components/PersonalActions'
import { QueuePanel } from '../components/QueuePanel'
import { DirectMediaWatch } from '../components/DirectMediaWatch'

export function WatchPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const raw = params.get('url') ?? ''
  const media = useMemo(() => parseMediaUrl(raw), [raw])
  const directFile = useMemo(() => parseDirectMediaUrl(raw), [raw])
  const favorites = useAppStore((state) => state.favorites)
  const toggleFavorite = useAppStore((state) => state.toggleFavorite)
  const favorite = media ? favorites.some((item) => item.canonicalUrl === media.canonicalUrl) : false
  const theater = usePersonalStore((state) => state.preferences.theaterMode)

  if (directFile) return <DirectMediaWatch file={directFile} />

  // Record the link in history when it is opened, and only if history recording is enabled.
  useEffect(() => {
    if (!media) return
    recordOpenedMedia(toSavedMedia(media))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media?.canonicalUrl])

  if (!media) {
    return (
      <div className="page">
        <div className="empty-state page-empty">
          <div className="empty-icon"><MonitorPlay size={24} /></div>
          <h2>No supported link found</h2>
          <p>Go back and paste a supported provider link or a direct HTTPS MP4/MP3 file URL.</p>
          <Link className="primary-link" to="/">Back to home</Link>
        </div>
      </div>
    )
  }

  // When a video finishes, start the next queued item if auto-advance is on.
  const handleEnded = () => {
    const { preferences, popNextFromQueue } = usePersonalStore.getState()
    if (!preferences.autoAdvanceQueue) return
    const next = popNextFromQueue()
    if (next) navigate(watchPath(next.canonicalUrl))
  }

  return (
    <div className={`page watch-page ${theater ? 'is-theater' : ''}`}>
      <Link to="/" className="back-link"><ArrowLeft size={16} /> Back to discover</Link>
      <div className="watch-heading">
        <div>
          <div className="section-kicker">{media.kind === 'live' ? 'LIVE STREAM' : 'NOW WATCHING'}</div>
          <h1>{media.providerLabel} {media.kind === 'live' ? 'stream' : 'video'}</h1>
          <p>Playback is provided by the platform's official player.</p>
        </div>
        <button
          className={`outline-button ${favorite ? 'is-saved' : ''}`}
          onClick={() => toggleFavorite({ ...toSavedMedia(media), title: `${media.providerLabel} ${media.kind}` })}
        >
          <Heart size={16} fill={favorite ? 'currentColor' : 'none'} /> {favorite ? 'Saved' : 'Save'}
        </button>
      </div>

      <div className="player-frame">
        <ProviderPlayer key={media.canonicalUrl} media={media} onEnded={handleEnded} />
      </div>

      <PersonalActions media={media} />

      <div className="watch-details">
        <div className="detail-card"><div className="detail-icon"><RadioTower size={18} /></div><div><strong>{media.providerLabel}</strong><span>Detected provider</span></div></div>
        <div className="detail-card"><div className="detail-icon"><Info size={18} /></div><div><strong>{media.kind === 'live' ? 'Live stream link' : 'Video link'}</strong><span>Detected content type</span></div></div>
      </div>

      <QueuePanel />

      <div className="notice-card">
        <Info size={17} />
        <p>Some videos cannot be embedded due to creator settings, privacy, age or regional restrictions. The official provider player may display its own controls, branding and advertising.</p>
      </div>
      <a className="player-external-plain" href={media.canonicalUrl} target="_blank" rel="noreferrer">
        Open on {media.providerLabel} <ExternalLink size={13} />
      </a>
    </div>
  )
}
