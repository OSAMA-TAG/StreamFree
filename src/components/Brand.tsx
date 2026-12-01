import { Radio } from 'lucide-react'
import { Link } from 'react-router-dom'

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="StreamFree home">
      <span className="brand-mark"><Radio size={19} strokeWidth={2.4} /></span>
      <span>stream<span>free</span><i>.</i></span>
    </Link>
  )
}
