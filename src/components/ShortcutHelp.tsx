import { X } from 'lucide-react'
import { SHORTCUT_REFERENCE, type ShortcutSupport } from '../player/shortcuts'

interface Props {
  support: ShortcutSupport
  onClose: () => void
}

/** Lists only the shortcuts the current provider actually responds to. */
export function ShortcutHelp({ support, onClose }: Props) {
  const entries = SHORTCUT_REFERENCE.filter((entry) => !entry.needs || support[entry.needs])
  return (
    <div className="shortcut-help" role="dialog" aria-modal="false" aria-labelledby="shortcut-help-title">
      <div className="shortcut-help-header">
        <strong id="shortcut-help-title">Keyboard shortcuts</strong>
        <button type="button" className="icon-button small" onClick={onClose} aria-label="Close keyboard shortcuts">
          <X size={15} />
        </button>
      </div>
      <dl className="shortcut-list">
        {entries.map((entry) => (
          <div key={entry.keys} className="shortcut-row">
            <dt><kbd>{entry.keys}</kbd></dt>
            <dd>{entry.label}</dd>
          </div>
        ))}
      </dl>
      <p className="shortcut-note">Shortcuts work when focus is not in a text field. Some providers handle a key themselves.</p>
    </div>
  )
}
