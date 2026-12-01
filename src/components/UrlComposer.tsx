import { useMemo, useState, type FormEvent } from 'react'
import { ArrowUpRight, CheckCircle2, Link2, LoaderCircle, XCircle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { parseMediaUrl } from '../lib/parseMediaUrl'
import { recordOpenedMedia } from '../personal/recordOpened'

export function UrlComposer() {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const parsed = useMemo(() => parseMediaUrl(value), [value])
  const hasInput = value.trim().length > 0

  function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!parsed) {
      setError('We could not recognize this link. Check the URL and try a supported public video, channel, live or clip link.')
      return
    }
    setBusy(true)
    const item = {
      ...parsed,
      title: `${parsed.providerLabel} ${parsed.kind === 'live' ? 'live stream' : parsed.kind}`,
      savedAt: Date.now(),
    }
    recordOpenedMedia(item)
    window.setTimeout(() => navigate(`/watch?url=${encodeURIComponent(parsed.canonicalUrl)}`), 180)
  }

  return (
    <form className="url-composer" onSubmit={submit}>
      <div className="composer-icon"><Link2 size={19} /></div>
      <input
        aria-label="Streaming URL"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'url-composer-feedback' : 'url-composer-hint'}
        value={value}
        onChange={(event) => { setValue(event.target.value); setError('') }}
        placeholder="Paste a YouTube, Twitch, Vimeo or Dailymotion link..."
        spellCheck={false}
        autoComplete="url"
      />
      <button className="play-button" type="submit" disabled={!value.trim() || busy}>
        {busy ? <LoaderCircle className="spin" size={17} /> : <>Open stream <ArrowUpRight size={16} /></>}
      </button>
      {error && <p id="url-composer-feedback" className="composer-error" role="alert"><XCircle size={13} /> {error}</p>}
      {!error && hasInput && (
        <p id="url-composer-hint" className={`composer-feedback ${parsed ? 'valid' : 'pending'}`} aria-live="polite">
          {parsed ? <><CheckCircle2 size={13} /> {parsed.providerLabel} · {parsed.kind === 'live' ? 'Live channel / stream link' : parsed.kind === 'short' ? 'Short video' : parsed.kind === 'clip' ? 'Clip' : 'Video'} recognized</> : <>Enter a complete supported link to validate it.</>}
        </p>
      )}
    </form>
  )
}
