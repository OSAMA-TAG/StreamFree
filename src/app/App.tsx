import { useEffect, useRef, useState } from 'react'
import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Sidebar } from '../components/Sidebar'
import { Topbar } from '../components/Topbar'
import { Toaster } from '../components/Toaster'
import { HomePage } from '../features/HomePage'
import { WatchPage } from '../features/WatchPage'
import { Loader2 } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'

// Routes most visits do not need are split into their own chunks so the first load stays small.
const FavoritesPage = lazy(() => import('../features/LibraryPages').then((m) => ({ default: m.FavoritesPage })))
const HistoryPage = lazy(() => import('../features/LibraryPages').then((m) => ({ default: m.HistoryPage })))
const LivePage = lazy(() => import('../features/LibraryPages').then((m) => ({ default: m.LivePage })))
const PlaylistsPage = lazy(() => import('../features/PlaylistsPage').then((m) => ({ default: m.PlaylistsPage })))
const SearchPage = lazy(() => import('../features/SearchPage').then((m) => ({ default: m.SearchPage })))
const SettingsPage = lazy(() => import('../features/SettingsPage').then((m) => ({ default: m.SettingsPage })))

function RouteFallback() {
  return <div className="route-loading" role="status" aria-live="polite"><Loader2 size={18} className="spin" /> Loading…</div>
}

const titles: Record<string, string> = {
  '/': 'Discover',
  '/watch': 'Now watching',
  '/live': 'Live streams',
  '/history': 'Watch history',
  '/favorites': 'Favorites',
  '/playlists': 'Playlists',
  '/search': 'Search',
  '/settings': 'Settings',
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const theme = useAppStore((state) => state.theme)
  const mainRef = useRef<HTMLElement | null>(null)
  const firstRender = useRef(true)

  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])

  // On navigation: close the mobile menu, scroll to top, and move focus to the new page so keyboard and screen reader users start from the content.
  useEffect(() => {
    setMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    mainRef.current?.focus({ preventScroll: true })
  }, [location.pathname])

  const title = titles[location.pathname] ?? (location.pathname.startsWith('/playlists/') ? 'Playlist' : 'StreamFree')
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="main-shell">
        <Topbar onMenu={() => setMenuOpen(true)} title={title} />
        <main id="main-content" ref={mainRef} tabIndex={-1} className="main-content">
          <div key={location.pathname} className="route-view">
            <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/watch" element={<WatchPage />} />
              <Route path="/live" element={<LivePage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/favorites" element={<FavoritesPage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/playlists" element={<PlaylistsPage />} />
              <Route path="/playlists/:id" element={<PlaylistsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
          </div>
          <footer className="app-footer"><span>© {new Date().getFullYear()} STREAMFREE</span><span>Made for a more focused watch.</span><a href="https://mhammadosama.github.io/portfolio/" target="_blank" rel="noopener noreferrer">Created By Muhammad Osama</a></footer>
        </main>
      </div>
      <Toaster />
    </div>
  )
}
