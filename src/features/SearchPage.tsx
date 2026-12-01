import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, Clock, Flame, ListPlus, Play, RefreshCw, Search, X } from 'lucide-react'
import { fetchFeatured, searchMedia } from '../discovery/client'
import type { DiscoveryError, DiscoveryOutcome, DiscoveryProvider, KindFilter, ProviderFilter, SearchResult } from '../discovery/types'
import { DISCOVERY_PROVIDERS, FEATURED_PROVIDERS } from '../discovery/types'
import { DISCOVERY_PROXY_URL } from '../discovery/config'
import { parseMediaUrl } from '../lib/parseMediaUrl'
import { usePersonalStore } from '../personal/usePersonalStore'
import { suggestSearchTerms } from '../personal/logic'
import { watchPath } from '../personal/recordOpened'
import { toSavedMedia } from '../components/PersonalActions'
import { notify } from '../lib/toast'

const PROVIDER_LABELS: Record<DiscoveryProvider, string> = {
  youtube: 'YouTube',
  twitch: 'Twitch',
  vimeo: 'Vimeo',
  dailymotion: 'Dailymotion',
}

const PROVIDER_OPTIONS: { id: ProviderFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  ...DISCOVERY_PROVIDERS.map((id) => ({ id, label: PROVIDER_LABELS[id] })),
]

const KIND_OPTIONS: { id: KindFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'video', label: 'Videos' },
  { id: 'live', label: 'Live' },
  { id: 'clip', label: 'Clips' },
]

type LoadState =
  | { status: 'loading' }
  | { status: 'done'; outcome: DiscoveryOutcome; mode: 'search' | 'featured' }

const isProviderFilter = (value: string | null): value is ProviderFilter =>
  value === 'all' || (value !== null && (DISCOVERY_PROVIDERS as readonly string[]).includes(value))

function matchesKind(result: SearchResult, kind: KindFilter): boolean {
  if (kind === 'all') return true
  if (kind === 'video') return result.kind === 'video' || result.kind === 'short'
  return result.kind === kind
}

function kindLabel(kind: SearchResult['kind']): string {
  switch (kind) {
    case 'live': return 'Live'
    case 'clip': return 'Clip'
    case 'short': return 'Short'
    default: return 'Video'
  }
}

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const q = (params.get('q') ?? '').trim()
  const providerParam = params.get('provider')
  const provider: ProviderFilter = isProviderFilter(providerParam) ? providerParam : 'all'

  const [draft, setDraft] = useState(q)
  const [kind, setKind] = useState<KindFilter>('all')
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const searchHistory = usePersonalStore((s) => s.searchHistory)
  const recordSearch = usePersonalStore((s) => s.recordSearch)
  const enqueue = usePersonalStore((s) => s.enqueue)

  useEffect(() => { setDraft(q) }, [q])

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading' })
    const run = q
      ? searchMedia(q, provider, controller.signal).then((outcome) => ({ outcome, mode: 'search' as const }))
      : fetchFeatured(provider, controller.signal).then((outcome) => ({ outcome, mode: 'featured' as const }))
    run.then(({ outcome, mode }) => {
      if (controller.signal.aborted) return
      setState({ status: 'done', outcome, mode })
    })
    return () => controller.abort()
  }, [q, provider, attempt])

  const setQuery = (nextQ: string, nextProvider: ProviderFilter) => {
    const next = new URLSearchParams()
    if (nextQ) next.set('q', nextQ)
    if (nextProvider !== 'all') next.set('provider', nextProvider)
    setParams(next)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const term = draft.trim()
    if (!term) return
    recordSearch(term)
    setQuery(term, provider)
  }

  const suggestions = suggestSearchTerms(searchHistory, draft)
  const outcome = state.status === 'done' ? state.outcome : null
  const results = outcome?.ok ? outcome.results.filter((r) => matchesKind(r, kind)) : []
  const featuredOnly = state.status === 'done' && state.mode === 'featured'
  const providerLabel = provider === 'all' ? 'all platforms' : PROVIDER_LABELS[provider]

  return (
    <div className="page search-page">
      <div className="page-intro">
        <div className="section-kicker">FIND SOMETHING TO WATCH</div>
        <h1>{q ? `Results for “${q}”` : 'Search'}</h1>
        <p>Search official APIs on the platforms StreamFree supports. Your searches stay on this device.</p>
      </div>

      <form className="search-form" role="search" onSubmit={submit}>
        <label className="visually-hidden" htmlFor="search-input">Search supported platforms</label>
        <div className="search-field">
          <Search size={17} aria-hidden="true" />
          <input
            id="search-input"
            className="search-input"
            type="search"
            value={draft}
            maxLength={120}
            placeholder={`Search ${providerLabel}…`}
            onChange={(event) => setDraft(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          {draft && (
            <button type="button" className="icon-button small" aria-label="Clear search" onClick={() => setDraft('')}>
              <X size={15} />
            </button>
          )}
        </div>
        <button type="submit" className="primary-link button-reset" disabled={!draft.trim()}>Search</button>
      </form>

      {suggestions.length > 0 && (
        <div className="suggestions" aria-label={draft.trim() ? 'Matching recent searches' : 'Recent searches'}>
          <span className="suggestions-label"><Clock size={13} /> {draft.trim() ? 'Matching' : 'Recent'}</span>
          {suggestions.map((term) => (
            <button key={term} type="button" className="chip" onClick={() => { setDraft(term); setQuery(term, provider); recordSearch(term) }}>
              {term}
            </button>
          ))}
        </div>
      )}

      <div className="filter-row">
        <div className="chip-group" role="group" aria-label="Platform">
          {PROVIDER_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`chip ${provider === option.id ? 'is-active' : ''}`}
              aria-pressed={provider === option.id}
              onClick={() => setQuery(q, option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
        {outcome?.ok && outcome.results.length > 0 && (
          <div className="chip-group" role="group" aria-label="Content type">
            {KIND_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`chip ${kind === option.id ? 'is-active' : ''}`}
                aria-pressed={kind === option.id}
                onClick={() => setKind(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {featuredOnly && (
        <div className="section-heading trending-heading">
          <div><div className="section-kicker">OFFICIAL LISTS</div><h2><Flame size={18} /> Trending now</h2></div>
          <span className="muted-note">From YouTube and Twitch.</span>
        </div>
      )}


      {!DISCOVERY_PROXY_URL && (
        <div className="notice-card search-notice" role="status">
          <AlertTriangle size={17} />
          <div>
            <strong>Search is not set up yet</strong>
            <p>This copy of StreamFree is not connected to its search service. You can still paste any supported link on the Discover page.</p>
          </div>
        </div>
      )}

      {state.status === 'loading' && DISCOVERY_PROXY_URL && (
        <ul className="result-grid" aria-label="Loading results" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="result-card skeleton-card" aria-hidden="true">
              <div className="result-thumb skeleton" />
              <div className="skeleton-line" />
              <div className="skeleton-line short" />
            </li>
          ))}
        </ul>
      )}

      {outcome && !outcome.ok && outcome.error.code !== 'aborted' && outcome.error.code !== 'not-configured' && (
        <ErrorPanel error={outcome.error} onRetry={() => setAttempt((n) => n + 1)} />
      )}

      {outcome?.ok && outcome.failed.length > 0 && (
        <p className="notice-card search-notice" role="status">
          <AlertTriangle size={15} /> Some platforms did not respond: {outcome.failed.map((id) => PROVIDER_LABELS[id]).join(', ')}. Showing what loaded.
        </p>
      )}

      {outcome?.ok && results.length === 0 && (
        <div className="empty-state page-empty">
          <div className="empty-icon"><Search size={22} /></div>
          <h2>{outcome.results.length === 0 ? (q ? 'No results' : 'Nothing trending right now') : 'Nothing matches this filter'}</h2>
          <p>{q
            ? outcome.results.length === 0 ? `Nothing matched “${q}” on ${providerLabel}. Try different words.` : 'Try another content type.'
            : featuredOnly && provider !== 'all' && !FEATURED_PROVIDERS.includes(provider)
              ? 'Trending is available for YouTube and Twitch.'
              : 'Official trending lists are empty at the moment. Try again later.'}</p>
        </div>
      )}

      {results.length > 0 && (
        <ul className="result-grid" aria-label={featuredOnly ? 'Trending results' : 'Search results'}>
          {results.map((result) => (
            <li key={result.url} className="result-card">
              <button
                type="button"
                className="result-open"
                aria-label={`Open ${result.title}`}
                onClick={() => navigate(watchPath(result.url))}
              >
                <div className="result-thumb">
                  {result.thumbnailUrl
                    ? <img src={result.thumbnailUrl} alt="" loading="lazy" referrerPolicy="no-referrer"
                        onError={(event) => { event.currentTarget.style.display = 'none' }} />
                    : <Play size={20} fill="currentColor" />}
                </div>
                <div className="result-info">
                  <strong>{result.title}</strong>
                  <span>{result.channel || PROVIDER_LABELS[result.provider]}</span>
                </div>
              </button>
              <div className="result-foot">
                <span className={`result-badge provider-${result.provider}`}>{PROVIDER_LABELS[result.provider]}</span>
                <span className="result-kind">{kindLabel(result.kind)}</span>
                <button
                  type="button"
                  className="icon-button small"
                  aria-label={`Add ${result.title} to queue`}
                  onClick={() => {
                    const parsed = parseMediaUrl(result.url)
                    if (!parsed) return
                    const outcome = enqueue(toSavedMedia(parsed))
                    notify(outcome.ok ? `Added “${result.title}” to your queue.` : outcome.error, outcome.ok ? 'success' : 'error')
                  }}
                >
                  <ListPlus size={15} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ErrorPanel({ error, onRetry }: { error: DiscoveryError; onRetry: () => void }) {
  return (
    <div className="empty-state page-empty" role="alert">
      <div className="empty-icon"><AlertTriangle size={22} /></div>
      <h2>Search did not finish</h2>
      <p>{error.message}</p>
      <button type="button" className="outline-button" onClick={onRetry}><RefreshCw size={14} /> Try again</button>
    </div>
  )
}
