import { useNavigate } from 'react-router-dom'
import { Play, X } from 'lucide-react'
import { usePersonalStore } from '../personal/usePersonalStore'
import { shouldResume } from '../personal/logic'
import { watchPath } from '../personal/recordOpened'
import { formatTime, progressPercent } from '../lib/formatTime'

interface Props { limit?: number }

/** Videos with a saved, resumable position. Renders nothing when there are none. */
export function ContinueWatching({ limit = 4 }: Props) {
  const progress = usePersonalStore((state) => state.progress)
  const clearProgress = usePersonalStore((state) => state.clearProgress)
  const navigate = useNavigate()
  const items = progress.filter((entry) => shouldResume(entry.position, entry.duration)).slice(0, limit)
  if (items.length === 0) return null

  return (
    <section className="content-section continue-section" aria-labelledby="continue-heading">
      <div className="section-heading">
        <div>
          <div className="section-kicker">PICK UP WHERE YOU LEFT OFF</div>
          <h2 id="continue-heading">Continue watching</h2>
        </div>
      </div>
      <ul className="continue-list">
        {items.map((entry) => {
          const percent = progressPercent(entry.position, entry.duration)
          return (
            <li key={entry.media.canonicalUrl} className="continue-item">
              <button
                type="button"
                className="continue-open"
                onClick={() => navigate(watchPath(entry.media.canonicalUrl))}
              >
                <Play size={16} fill="currentColor" />
                <div className="continue-info">
                  <strong>{entry.media.title}</strong>
                  <span>
                    {entry.media.providerLabel} · {entry.duration > 0
                      ? `${formatTime(entry.position)} of ${formatTime(entry.duration)}`
                      : `Resume at ${formatTime(entry.position)}`}
                  </span>
                  {entry.duration > 0 && (
                    <span className="progress-track" aria-hidden="true">
                      <span className="progress-fill" style={{ width: `${percent}%` }} />
                    </span>
                  )}
                </div>
              </button>
              <button
                type="button"
                className="icon-button small"
                aria-label={`Remove ${entry.media.title} from continue watching`}
                onClick={() => clearProgress(entry.media.canonicalUrl)}
              >
                <X size={15} />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
