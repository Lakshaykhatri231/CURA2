const DAY = 86_400_000

/** ISO timestamp for N days before `from`, pinned to a clinic-hours time. */
export function daysAgo(n: number, from = new Date(), hour = 10, minute = 30): string {
  const d = new Date(from.getTime() - n * DAY)
  d.setHours(hour, minute, 0, 0)
  return d.toISOString()
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = {}) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', ...opts })
}

export function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
}

export function formatLongToday(d = new Date()) {
  return d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

export function relativeDays(iso: string, now = new Date()) {
  const diff = Math.round((startOfDay(now) - startOfDay(new Date(iso))) / DAY)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff < 0) return `In ${-diff} days`
  if (diff < 7) return `${diff} days ago`
  if (diff < 60) return `${Math.round(diff / 7)} weeks ago`
  return `${Math.round(diff / 30)} months ago`
}

export function daysBetween(a: string, b: string) {
  return Math.round(Math.abs(startOfDay(new Date(a)) - startOfDay(new Date(b))) / DAY)
}

function startOfDay(d: Date) {
  const c = new Date(d)
  c.setHours(0, 0, 0, 0)
  return c.getTime()
}

export function greeting(d = new Date()) {
  const h = d.getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export function formatDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(s / 60)
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
