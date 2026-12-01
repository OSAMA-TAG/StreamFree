import { ArrowLeft, Info, RadioTower } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { DirectMediaFile } from '../lib/parseDirectMediaUrl'
import { DirectMediaDownload } from './DirectMediaDownload'

interface Props {
  file: DirectMediaFile
}

export function DirectMediaWatch({ file }: Props) {
  const isVideo = file.kind === 'video'

  return (
    <div className="page watch-page">
      <Link to="/" className="back-link"><ArrowLeft size={16} /> Back to discover</Link>
      <div className="watch-heading">
        <div>
          <div className="section-kicker">DIRECT MEDIA FILE</div>
          <h1>{isVideo ? 'Video file' : 'Audio file'}</h1>
          <p>Playback uses the direct file URL. Only files you have permission to download should be saved.</p>
        </div>
      </div>

      <div className="player-frame direct-media-frame">
        {isVideo ? (
          <video
            className="direct-media-player"
            controls
            controlsList="nodownload"
            playsInline
            preload="metadata"
            ref={(element) => {
              if (!element || element.src === file.url) return
              element.setAttribute('referrerpolicy', 'no-referrer')
              element.src = file.url
            }}
            aria-label="Direct video preview"
          />
        ) : (
          <audio
            className="direct-media-audio"
            controls
            controlsList="nodownload"
            preload="metadata"
            ref={(element) => {
              if (!element || element.src === file.url) return
              element.setAttribute('referrerpolicy', 'no-referrer')
              element.src = file.url
            }}
            aria-label="Direct audio preview"
          />
        )}
      </div>

      <DirectMediaDownload file={file} />

      <div className="watch-details">
        <div className="detail-card"><div className="detail-icon"><RadioTower size={18} /></div><div><strong>Direct file</strong><span>Not an embedded platform stream</span></div></div>
        <div className="detail-card"><div className="detail-icon"><Info size={18} /></div><div><strong>{file.extension.toUpperCase()} · original quality</strong><span>No conversion or quality changes</span></div></div>
      </div>
    </div>
  )
}
