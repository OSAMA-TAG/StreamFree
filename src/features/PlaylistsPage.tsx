import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowDown, ArrowUp, ListPlus, ListVideo, Play, Trash2, X } from 'lucide-react'
import { usePersonalStore } from '../personal/usePersonalStore'
import { watchPath } from '../personal/recordOpened'
import { notify } from '../lib/toast'
import type { Playlist } from '../personal/types'

export function PlaylistsPage() {
  const { id } = useParams()
  return id ? <PlaylistDetail key={id} id={id} /> : <PlaylistList />
}

function PlaylistList() {
  const playlists = usePersonalStore((state) => state.playlists)
  const createPlaylist = usePersonalStore((state) => state.createPlaylist)
  const deletePlaylist = usePersonalStore((state) => state.deletePlaylist)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  function submit(event: FormEvent) {
    event.preventDefault()
    const result = createPlaylist(name)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setName('')
    setError('')
    navigate(`/playlists/${result.value}`)
  }

  return (
    <div className="page library-page">
      <div className="page-intro">
        <div className="section-kicker">YOUR LIBRARY</div>
        <h1>Playlists</h1>
        <p>Group the streams you like into collections. Saved only on this device.</p>
      </div>

      <form className="playlist-create" onSubmit={submit}>
        <label className="visually-hidden" htmlFor="playlist-name">New playlist name</label>
        <input
          id="playlist-name"
          className="text-input"
          value={name}
          maxLength={120}
          placeholder="New playlist name"
          onChange={(event) => { setName(event.target.value); setError('') }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'playlist-error' : undefined}
        />
        <button type="submit" className="primary-link button-reset" disabled={!name.trim()}>
          <ListPlus size={15} /> Create
        </button>
      </form>
      {error && <p id="playlist-error" role="alert" className="form-error">{error}</p>}

      {playlists.length ? (
        <ul className="playlist-grid">
          {playlists.map((playlist) => (
            <li key={playlist.id} className="playlist-card">
              <Link to={`/playlists/${playlist.id}`} className="playlist-card-link">
                <ListVideo size={20} />
                <strong>{playlist.name}</strong>
                <span>{playlist.items.length} {playlist.items.length === 1 ? 'item' : 'items'}</span>
              </Link>
              <button
                type="button"
                className="icon-button small danger-hover"
                aria-label={`Delete playlist ${playlist.name}`}
                onClick={() => {
                  if (window.confirm(`Delete “${playlist.name}”? Its items will be removed from this playlist only.`)) {
                    deletePlaylist(playlist.id)
                  }
                }}
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty-state page-empty">
          <div className="empty-icon"><ListVideo size={23} /></div>
          <h2>No playlists yet</h2>
          <p>Create one above, then add streams from any watch page.</p>
        </div>
      )}
    </div>
  )
}

function PlaylistDetail({ id }: { id: string }) {
  const playlist = usePersonalStore((state) => state.playlists.find((entry) => entry.id === id))
  if (!playlist) {
    return (
      <div className="page library-page">
        <div className="empty-state page-empty">
          <div className="empty-icon"><X size={23} /></div>
          <h2>Playlist not found</h2>
          <p>It may have been deleted on this device.</p>
          <Link className="primary-link" to="/playlists">Back to playlists</Link>
        </div>
      </div>
    )
  }
  return <PlaylistEditor playlist={playlist} />
}

function PlaylistEditor({ playlist }: { playlist: Playlist }) {
  const renamePlaylist = usePersonalStore((state) => state.renamePlaylist)
  const deletePlaylist = usePersonalStore((state) => state.deletePlaylist)
  const removeFromPlaylist = usePersonalStore((state) => state.removeFromPlaylist)
  const movePlaylistItem = usePersonalStore((state) => state.movePlaylistItem)
  const enqueue = usePersonalStore((state) => state.enqueue)
  const setQueue = usePersonalStore((state) => state.setQueue)
  const navigate = useNavigate()
  const [draft, setDraft] = useState(playlist.name)

  const items = playlist.items
  const count = items.length

  function rename(event: FormEvent) {
    event.preventDefault()
    const result = renamePlaylist(playlist.id, draft)
    notify(result.ok ? 'Renamed.' : result.error, result.ok ? 'success' : 'error')
  }

  return (
    <div className="page library-page">
      <Link to="/playlists" className="back-link"><ArrowLeft size={16} /> All playlists</Link>
      <form className="playlist-rename" onSubmit={rename}>
        <label className="visually-hidden" htmlFor="rename-playlist">Playlist name</label>
        <input
          id="rename-playlist"
          className="text-input title-input"
          value={draft}
          maxLength={120}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="outline-button" disabled={!draft.trim() || draft.trim() === playlist.name}>Rename</button>
      </form>
      <div className="playlist-toolbar">
        <span className="playlist-meta">{count} {count === 1 ? 'item' : 'items'}</span>
        <div className="playlist-toolbar-actions">
          <button
            type="button"
            className="outline-button"
            disabled={count === 0}
            onClick={() => {
              // "Play all" replaces the current queue with the rest of this playlist.
              setQueue(items.slice(1))
              navigate(watchPath(items[0].canonicalUrl))
            }}
          >
            <Play size={14} /> Play all
          </button>
          <button
            type="button"
            className="outline-button danger-button"
            onClick={() => {
              if (window.confirm(`Delete playlist “${playlist.name}”?`)) {
                deletePlaylist(playlist.id)
                navigate('/playlists')
              }
            }}
          >
            <Trash2 size={14} /> Delete playlist
          </button>
        </div>
      </div>

      {count ? (
        <ol className="media-list playlist-items">
          {items.map((item, index) => (
            <li key={item.canonicalUrl} className="playlist-item">
              <span className="queue-position">{index + 1}</span>
              <div className="queue-info">
                <strong>{item.title}</strong>
                <span>{item.providerLabel}</span>
              </div>
              <div className="media-actions">
                <button type="button" className="icon-button small" aria-label={`Move ${item.title} up`} disabled={index === 0}
                  onClick={() => movePlaylistItem(playlist.id, index, -1)}><ArrowUp size={15} /></button>
                <button type="button" className="icon-button small" aria-label={`Move ${item.title} down`} disabled={index === count - 1}
                  onClick={() => movePlaylistItem(playlist.id, index, 1)}><ArrowDown size={15} /></button>
                <button type="button" className="icon-button small" aria-label={`Open ${item.title}`}
                  onClick={() => navigate(watchPath(item.canonicalUrl))}><Play size={15} /></button>
                <button type="button" className="icon-button small" aria-label={`Add ${item.title} to queue`}
                  onClick={() => {
                    const result = enqueue(item)
                    notify(result.ok ? `Added “${item.title}” to your queue.` : result.error, result.ok ? 'success' : 'error')
                  }}><ListPlus size={15} /></button>
                <button type="button" className="icon-button small danger-hover" aria-label={`Remove ${item.title} from playlist`}
                  onClick={() => removeFromPlaylist(playlist.id, item.canonicalUrl)}><X size={15} /></button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <div className="empty-state page-empty">
          <div className="empty-icon"><ListVideo size={23} /></div>
          <h2>This playlist is empty</h2>
          <p>Open any stream and choose “Save to playlist”.</p>
        </div>
      )}
    </div>
  )
}
