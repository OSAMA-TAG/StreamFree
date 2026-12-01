/** Formats seconds as m:ss or h:mm:ss. Non-finite or negative input renders as 0:00. */
export function formatTime(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  const pad = (value: number) => String(value).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`
}

/** Percentage watched, clamped to 0–100. Returns 0 when the duration is unknown. */
export function progressPercent(position: number, duration: number): number {
  if (!(duration > 0) || !Number.isFinite(position)) return 0
  return Math.max(0, Math.min(100, Math.round((position / duration) * 100)))
}
