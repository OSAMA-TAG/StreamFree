import { useNavigate } from 'react-router-dom'
import { ListMusic, Play, Trash2 } from 'lucide-react'
import { usePersonalStore } from '../personal/usePersonalStore'
import { watchPath } from '../personal/recordOpened'

/** Upcoming items. Hidden entirely when the queue is empty. */
export function QueuePanel() {
  const queue = usePersonalStore((state) => state.queue)
  const removeFromQueue = usePersonalStore((state) => state.removeFromQueue)
  const clearQueue = usePersonalStore((state) => state.clearQueue)
  const popNextFromQueue = usePersonalStore((state) => state.popNextFromQueue)
  const navigate = useNavigate()

  if (queue.length === 0) return null

  return (
    <section className="queue-panel" aria-labelledby="queue-heading">
      <div className="queue-header">
        <h2 id="queue-heading"><ListMusic size={16} /> Up next <span className="queue-count">{queue.length}</span></h2>
        <div className="queue-header-actions">
          <button type="button" className="outline-button small-button" onClick={() => {
            const next = popNextFromQueue()
            if (next) navigate(watchPath(next.canonicalUrl))
          }}>
            <Play size={14} /> Play next
          </button>
          <button type="button" className="outline-button small-button" onClick={clearQueue}>Clear</button>
        </div>
      </div>
      <ol className="queue-list">
        {queue.map((item, index) => (
          <li key={item.canonicalUrl} className="queue-item">
            <span className="queue-position">{index + 1}</span>
            <div className="queue-info">
              <strong>{item.title}</strong>
              <span>{item.providerLabel}</span>
            </div>
            <button
              type="button"
              className="icon-button small"
              aria-label={`Play ${item.title} now`}
              onClick={() => {
                removeFromQueue(item.canonicalUrl)
                navigate(watchPath(item.canonicalUrl))
              }}
            >
              <Play size={15} />
            </button>
            <button
              type="button"
              className="icon-button small danger-hover"
              aria-label={`Remove ${item.title} from queue`}
              onClick={() => removeFromQueue(item.canonicalUrl)}
            >
              <Trash2 size={15} />
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
