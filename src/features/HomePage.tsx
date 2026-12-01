import { ArrowRight, ArrowUpRight, Clock3, Heart, ListVideo, RadioTower, Search, Sparkles, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { UrlComposer } from '../components/UrlComposer'
import { ProviderPills } from '../components/ProviderPills'
import { MediaRow } from '../components/MediaRow'
import { ContinueWatching } from '../components/ContinueWatching'
import { useAppStore } from '../store/useAppStore'
import { usePersonalStore } from '../personal/usePersonalStore'

export function HomePage() {
  const history = useAppStore((state) => state.history)
  const favoriteCount = useAppStore((state) => state.favorites.length)
  const playlistCount = usePersonalStore((state) => state.playlists.length)
  const actions = [
    { to: '/search', label: 'Search', detail: 'Find streams across platforms', icon: Search },
    { to: '/playlists', label: 'Playlists', detail: playlistCount ? `${playlistCount} saved` : 'Build your first collection', icon: ListVideo },
    { to: '/favorites', label: 'Favorites', detail: favoriteCount ? `${favoriteCount} saved` : 'Keep what you love close', icon: Heart },
    { to: '/live', label: 'Live now', detail: 'Paste a live link to start', icon: RadioTower },
  ]
  return (
    <div className="page home-page">
      <section className="hero-panel">
        <div className="hero-orb orb-one" /><div className="hero-orb orb-two" />
        <div className="hero-content">
          <div className="eyebrow"><span className="eyebrow-spark"><Sparkles size={13} /></span> YOUR STREAMING SPACE, REIMAGINED</div>
          <h1>All your streams.<br /><span>One beautiful place.</span></h1>
          <p className="hero-copy">Drop in a link and settle into your next watch. A cleaner home for the streams you love.</p>
          <UrlComposer />
          <div className="supported-label">SUPPORTED LINK FORMATS</div>
          <ProviderPills />
        </div>
        <div className="hero-decoration" aria-hidden="true">
          <div className="decor-ring ring-a" /><div className="decor-ring ring-b" />
          <div className="floating-tile tile-youtube"><span className="tile-symbol">▶</span><span>YouTube</span></div>
          <div className="floating-tile tile-live"><span className="live-dot" /> LIVE NOW</div>
          <div className="floating-tile tile-wave"><span>〰</span></div>
          <div className="hero-play"><Zap size={25} fill="currentColor" /></div>
        </div>
        <div className="hero-bottom"><span><span className="status-dot" /> READY WHEN YOU ARE</span><span>01 / YOUR PERSONAL STREAMING HUB</span></div>
      </section>

      <section className="quick-stats">
        <div className="stat-card"><div className="stat-icon purple"><RadioTower size={18} /></div><div><strong>Multi-platform</strong><span>One place for supported links</span></div></div>
        <div className="stat-card"><div className="stat-icon mint"><Clock3 size={18} /></div><div><strong>Pick up anytime</strong><span>Your recent links stay nearby</span></div></div>
        <div className="stat-card"><div className="stat-icon amber"><Sparkles size={18} /></div><div><strong>Your space, your way</strong><span>Personalize your experience</span></div></div>
      </section>

      <section className="quick-actions" aria-label="Quick actions">
        {actions.map(({ to, label, detail, icon: Icon }) => (
          <Link key={to} to={to} className="action-card">
            <span className="stat-icon purple"><Icon size={18} aria-hidden="true" /></span>
            <span><strong>{label}</strong><span>{detail}</span></span>
          </Link>
        ))}
      </section>

      <ContinueWatching limit={3} />

      <section className="content-section">
        <div className="section-heading"><div><div className="section-kicker">YOUR ACTIVITY</div><h2>Recently opened</h2></div><Link to="/history" className="text-link">View history <ArrowRight size={15} /></Link></div>
        {history.length ? <div className="media-list">{history.slice(0, 4).map((item) => <MediaRow key={item.canonicalUrl} item={item} resolveMetadata />)}</div> :
          <div className="empty-state compact-empty"><div className="empty-icon"><Clock3 size={21} /></div><strong>Your watch history starts here</strong><p>Paste a supported link above and it will show up here.</p></div>}
      </section>
      <div className="home-footnote"><span>BUILT FOR YOUR WATCHLIST</span><span><ArrowUpRight size={13} /> Provider availability and playback rules still apply.</span></div>
    </div>
  )
}
