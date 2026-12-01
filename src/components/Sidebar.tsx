import { Compass, Heart, History, Home, ListVideo, RadioTower, Search, Settings2, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { Brand } from './Brand'
import { useAppStore } from '../store/useAppStore'
import { usePersonalStore } from '../personal/usePersonalStore'

interface NavItem {
  to: string
  label: string
  icon: typeof Home
  end?: boolean
  live?: boolean
  badge?: 'favorites' | 'playlists'
}

const mainLinks: NavItem[] = [
  { to: '/', label: 'Discover', icon: Home, end: true },
  { to: '/live', label: 'Live streams', icon: RadioTower, live: true },
  { to: '/search', label: 'Search', icon: Search },
]
const libraryLinks: NavItem[] = [
  { to: '/history', label: 'Watch history', icon: History },
  { to: '/favorites', label: 'Favorites', icon: Heart, badge: 'favorites' },
  { to: '/playlists', label: 'Playlists', icon: ListVideo, badge: 'playlists' },
]
const bottomLinks: NavItem[] = [{ to: '/settings', label: 'Settings', icon: Settings2 }]

interface Props { open: boolean; onClose: () => void }

export function Sidebar({ open, onClose }: Props) {
  const favoriteCount = useAppStore((state) => state.favorites.length)
  const playlistCount = usePersonalStore((state) => state.playlists.length)
  const counts = { favorites: favoriteCount, playlists: playlistCount }

  const renderLink = ({ to, label, icon: Icon, end, live, badge }: NavItem) => {
    const count = badge ? counts[badge] : 0
    return (
      <NavLink key={to} to={to} end={end} onClick={onClose} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
        <Icon size={18} aria-hidden="true" />
        <span>{label}</span>
        {live && <span className="live-dot" aria-label="Live" />}
        {count > 0 && <span className="nav-badge" aria-label={`${count} saved`}>{count}</span>}
      </NavLink>
    )
  }

  return (
    <>
      <div className={`sidebar-scrim ${open ? 'visible' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-top">
          <Brand />
          <button className="icon-button mobile-close" onClick={onClose} aria-label="Close menu"><X size={18} /></button>
        </div>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="nav-group" aria-label="Workspace">{mainLinks.map(renderLink)}</nav>
        <div className="sidebar-label library-label">YOUR LIBRARY</div>
        <nav className="nav-group" aria-label="Library">{libraryLinks.map(renderLink)}</nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <div className="note-icon"><Compass size={17} /></div>
            <strong>Your streams, one space.</strong>
            <p>Bring supported links together with a simpler viewing experience.</p>
          </div>
          <nav className="nav-group" aria-label="App">{bottomLinks.map(renderLink)}</nav>
          <div className="sidebar-foot">STREAMFREE <span>·</span> PHASE 07</div>
        </div>
      </aside>
    </>
  )
}
