import type { LabTest } from '@/types'

/** Outside the reference range, or a positive qualitative result. */
export function isAbnormal(t: LabTest) {
  if (t.qualitative) return t.qualitative === 'Positive'
  return (t.high !== undefined && t.value > t.high) || (t.low !== undefined && t.value < t.low)
}

export function direction(t: LabTest): 'high' | 'low' | 'positive' | 'negative' | 'normal' {
  if (t.qualitative) return t.qualitative === 'Positive' ? 'positive' : 'negative'
  if (t.high !== undefined && t.value > t.high) return 'high'
  if (t.low !== undefined && t.value < t.low) return 'low'
  return 'normal'
}

export function formatLabValue(t: LabTest) {
  if (t.qualitative) return t.qualitative
  return `${formatNumber(t.value)} ${t.unit}`.trim()
}

export function formatNumber(n: number) {
  return Number.isInteger(n) ? n.toLocaleString('en-IN') : String(n)
}

export function referenceRange(t: LabTest) {
  if (t.qualitative) return 'Negative'
  if (t.low !== undefined && t.high !== undefined) return `${formatNumber(t.low)}–${formatNumber(t.high)}`
  if (t.high !== undefined) return `< ${formatNumber(t.high)}`
  if (t.low !== undefined) return `> ${formatNumber(t.low)}`
  return '—'
}
