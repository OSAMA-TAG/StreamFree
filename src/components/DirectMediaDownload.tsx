import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Download, LoaderCircle } from 'lucide-react'
import type { DirectMediaFile } from '../lib/parseDirectMediaUrl'

const MAX_DOWNLOAD_BYTES = 250 * 1024 * 1024

export async function fetchDirectFile(file: DirectMediaFile, signal: AbortSignal): Promise<Blob> {
  const response = await fetch(file.url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
  })

  if (!response.ok) {
    throw new Error(`The file host returned HTTP ${response.status}.`)
  }

  const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
  if (contentType.includes('text/html') || contentType.includes('mpegurl') || contentType.includes('dash+xml')) {
    throw new Error('This link did not return a downloadable MP4 or MP3 file.')
  }

  const contentLength = Number(response.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > MAX_DOWNLOAD_BYTES) {
    throw new Error('Files larger than 250 MB cannot be downloaded here.')
  }

  if (!response.body) {
    throw new Error('This browser cannot read the file response safely.')
  }

  let size = 0
  const limitedStream = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.byteLength
      if (size > MAX_DOWNLOAD_BYTES) {
        throw new Error('Files larger than 250 MB cannot be downloaded here.')
      }
      controller.enqueue(chunk)
    },
  }))
  const blob = await new Response(limitedStream).blob()
  if (!blob.size) throw new Error('The file host returned an empty file.')
  return blob.slice(0, blob.size, file.extension === 'mp4' ? 'video/mp4' : 'audio/mpeg')
}

interface Props {
  file: DirectMediaFile
}

export function DirectMediaDownload({ file }: Props) {
  const [authorized, setAuthorized] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const activeRequest = useRef<AbortController | null>(null)

  useEffect(() => () => activeRequest.current?.abort(), [])

  async function download(event: FormEvent) {
    event.preventDefault()
    if (!authorized || busy) return

    const controller = new AbortController()
    activeRequest.current = controller
    setBusy(true)
    setError('')

    try {
      const blob = await fetchDirectFile(file, controller.signal)
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = `${file.fileName}.${file.extension}`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    } catch (reason) {
      if (controller.signal.aborted) return
      const message = reason instanceof TypeError
        ? 'The file could not be fetched. Its host must allow browser downloads (CORS).'
        : reason instanceof Error ? reason.message : 'The file could not be downloaded.'
      setError(message)
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null
        setBusy(false)
      }
    }
  }

  return (
    <form className="direct-download-card" onSubmit={download}>
      <div>
        <div className="section-kicker">DOWNLOAD ORIGINAL</div>
        <h2>{file.extension.toUpperCase()} · original quality</h2>
        <p>Downloads the direct file unchanged. StreamFree does not convert formats or extract video from streaming platforms.</p>
      </div>
      <label className="direct-download-permission">
        <input
          type="checkbox"
          checked={authorized}
          onChange={(event) => setAuthorized(event.target.checked)}
          disabled={busy}
        />
        I own this file or have permission to download it.
      </label>
      <button className="outline-button" type="submit" disabled={!authorized || busy}>
        {busy ? <><LoaderCircle className="spin" size={15} /> Downloading…</> : <><Download size={15} /> Download {file.extension.toUpperCase()}</>}
      </button>
      {error && <p className="direct-download-error" role="alert">{error}</p>}
      <p className="direct-download-note">Direct HTTPS MP4/MP3 files only · 250 MB maximum · file processing stays in this browser.</p>
    </form>
  )
}
