import { Heart, History, RadioTower, Trash2 } from 'lucide-react'
import { MediaRow } from '../components/MediaRow'
import { ContinueWatching } from '../components/ContinueWatching'
import { useAppStore } from '../store/useAppStore'

export function HistoryPage() {
  const history = useAppStore((state) => state.history)
  const remove = useAppStore((state) => state.removeHistoryItem)
  const clear = useAppStore((state) => state.clearHistory)
  return <div className="page library-page">
    <div className="page-intro"><div className="section-kicker">YOUR LIBRARY</div><div className="intro-title-row"><div><h1>Watch history</h1><p>Your recently opened streams, all in one list.</p></div>{history.length > 0 && <button className="outline-button" onClick={() => {
      if (window.confirm('Clear all watch history on this device?')) clear()
    }}><Trash2 size={15} /> Clear history</button>}</div></div>
    <ContinueWatching limit={6} />
    {history.length ? <div className="media-list">{history.map((item) => <MediaRow key={item.canonicalUrl} item={item} onRemove={() => remove(item.canonicalUrl)} />)}</div> : <Empty icon="history" title="Nothing in your history yet" copy="Links you open will appear here for quick access." />}
  </div>
}

export function FavoritesPage() {
  const favorites = useAppStore((state) => state.favorites)
  const clear = useAppStore((state) => state.clearFavorites)
  return <div className="page library-page">
    <div className="page-intro"><div className="section-kicker">YOUR LIBRARY</div><div className="intro-title-row"><div><h1>Favorites</h1><p>Keep the streams you want to come back to. Favorites act as bookmarks.</p></div>{favorites.length > 0 && <button className="outline-button" onClick={() => {
      if (window.confirm('Remove all favorites from this device?')) clear()
    }}><Trash2 size={15} /> Clear favorites</button>}</div></div>
    {favorites.length ? <div className="media-list">{favorites.map((item) => <MediaRow key={item.canonicalUrl} item={item} />)}</div> : <Empty icon="heart" title="Your favorites live here" copy="Save a supported stream to build your personal collection." />}
  </div>
}

export function LivePage() {
  return <div className="page library-page">
    <div className="page-intro"><div className="section-kicker">HAPPENING NOW</div><h1>Live streams</h1><p>Open a supported live link and watch it in your streaming space.</p></div>
    <div className="live-hero"><div className="live-hero-icon"><RadioTower size={26} /></div><div><span className="live-label"><span className="live-dot" /> LIVE STREAMING</span><h2>Your next live moment starts with a link.</h2><p>Paste a public Twitch or YouTube live URL on the Discover page. Live discovery feeds will be considered in a later phase.</p><a href="/" className="primary-link">Paste a live link</a></div></div>
  </div>
}

function Empty({ icon, title, copy }: { icon: 'history' | 'heart'; title: string; copy: string }) {
  const Icon = icon === 'heart' ? Heart : History
  return <div className="empty-state page-empty"><div className="empty-icon"><Icon size={23} /></div><h2>{title}</h2><p>{copy}</p></div>
}
