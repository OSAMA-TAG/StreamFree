import { Menu, Search, Sun, Moon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAppStore } from '../store/useAppStore'

interface Props { onMenu: () => void; title: string }

export function Topbar({ onMenu, title }: Props) {
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)
  return (
    <header className="topbar">
      <button className="icon-button menu-button" onClick={onMenu} aria-label="Open navigation"><Menu size={20} /></button>
      <div className="topbar-title">{title}</div>
      <div className="topbar-actions">
        <Link to="/search" className="topbar-search" aria-label="Search streams"><Search size={16} /><span>Search or paste a link</span></Link>
        <button className="icon-button theme-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div className="avatar">S</div>
      </div>
    </header>
  )
}
