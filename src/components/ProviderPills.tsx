import { Youtube, Twitch, Video, PlaySquare } from 'lucide-react'

const platforms = [
  { name: 'YouTube', icon: Youtube, color: 'youtube' },
  { name: 'Twitch', icon: Twitch, color: 'twitch' },
  { name: 'Vimeo', icon: Video, color: 'vimeo' },
  { name: 'Dailymotion', icon: PlaySquare, color: 'daily' },
]

export function ProviderPills() {
  return <div className="provider-row">{platforms.map(({ name, icon: Icon, color }) => (
    <span className="provider-pill" key={name}><Icon className={color} size={15} />{name}</span>
  ))}</div>
}
