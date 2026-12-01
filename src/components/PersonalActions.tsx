import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ListPlus, ListVideo } from 'lucide-react'
import type { ParsedMedia, SavedMedia } from '../types/media'
import { usePersonalStore } from '../personal/usePersonalStore'
import type { Result } from '../personal/logic'
import { notify } from '../lib/toast'

export function toSavedMedia(media: ParsedMedia): SavedMedia {
  return {
    ...media,
    title: `${media.providerLabel} ${media.kind === 'live' ? 'stream' : 'video'}`,
    savedAt: Date.now(),
  }
}

interface Props { media: ParsedMedia }

/** Queue and playlist actions for the open video. All data stays on this device. */
export function PersonalActions({ media }: Props) {
  const playlists = usePersonalStore((state) => state.playlists)
  const enqueue = usePersonalStore((state) => state.enqueue)
  const addToPlaylist = usePersonalStore((state) => state.addToPlaylist)
  const [playlistId, setPlaylistId] = useState('')

  const report = (result: Result<true>, success: string) => {
    notify(result.ok ? success : result.error, result.ok ? 'success' : 'error')
  }

  return (
    <div className="personal-actions">
      <button
        type="button"
        className="outline-button"
        onClick={() => report(enqueue(toSavedMedia(media)), 'Added to your queue.')}
      >
        <ListPlus size={15} /> Add to queue
      </button>

      {playlists.length > 0 ? (
        <>
          <label className="visually-hidden" htmlFor="save-to-playlist">Choose a playlist</label>
          <select
            id="save-to-playlist"
            className="select-input"
            value={playlistId}
            onChange={(event) => setPlaylistId(event.target.value)}
          >
            <option value="">Save to playlist…</option>
            {playlists.map((playlist) => (
              <option key={playlist.id} value={playlist.id}>{playlist.name}</option>
            ))}
          </select>
          {playlistId && (
            <button
              type="button"
              className="outline-button"
              onClick={() => report(addToPlaylist(playlistId, toSavedMedia(media)), 'Saved to playlist.')}
            >
              Save
            </button>
          )}
        </>
      ) : (
        <Link className="text-link" to="/playlists"><ListVideo size={14} /> Create a playlist</Link>
      )}

    </div>
  )
}
