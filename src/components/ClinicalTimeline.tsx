import { useEffect, useRef } from 'react'
import { ChevronRight, FlaskConical, HeartPulse, Pill, Stethoscope } from 'lucide-react'
import type { CuraDB, TimelineEvent } from '@/types'
import { formatDate } from '@/utils/dates'
import { cn } from '@/utils/cn'
import { isAbnormal } from '@/utils/labs'

const KIND = {
  consultation: { Icon: Stethoscope, dot: 'bg-brand text-paper' },
  prescription: { Icon: Pill, dot: 'bg-surface text-brand-700 border border-brand-200' },
  lab: { Icon: FlaskConical, dot: 'bg-surface text-info border border-[#c5d5e6]' },
  vitals: { Icon: HeartPulse, dot: 'bg-surface text-muted border border-line' },
} as const

function monthKey(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
}

/**
 * The patient's history as one line per record. Details open over the page
 * (`onOpen`), so the list stays easy to scan.
 * `merge` folds a visit's prescription into the visit's own row.
 */
export function ClinicalTimeline({
  events,
  db,
  highlightId,
  onOpen,
  merge = false,
}: {
  events: TimelineEvent[]
  db: CuraDB
  highlightId?: string | null
  onOpen: (e: TimelineEvent) => void
  merge?: boolean
}) {
  const refs = useRef<Record<string, HTMLLIElement | null>>({})

  useEffect(() => {
    if (!highlightId) return
    const match = events.find((e) => e.refId === highlightId || e.refId === highlightId.replace(/^VIT-/, ''))
    const el = match && refs.current[match.id]
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [highlightId, events])

  const visits = new Set(events.filter((e) => e.kind === 'consultation').map((e) => e.refId))
  const shown = merge
    ? events.filter((e) => {
        if (e.kind !== 'prescription') return true
        const rx = db.prescriptions.find((p) => p.id === e.refId)
        return !(rx?.consultationId && visits.has(rx.consultationId))
      })
    : events

  const groups: [string, TimelineEvent[]][] = []
  for (const e of shown) {
    const k = monthKey(e.date)
    const g = groups.find(([m]) => m === k)
    if (g) g[1].push(e)
    else groups.push([k, [e]])
  }

  return (
    <div className="space-y-6">
      {groups.map(([month, items]) => (
        <section key={month}>
          <h3 className="eyebrow mb-2 px-2">{month}</h3>
          <ol className="relative">
            <span className="absolute bottom-5 left-[22px] top-5 w-px bg-line" aria-hidden="true" />
            {items.map((e) => {
              const k = KIND[e.kind]
              const consult = e.kind === 'consultation' ? db.consultations.find((c) => c.id === e.refId) : undefined
              const rx = e.kind === 'prescription' ? db.prescriptions.find((p) => p.id === e.refId) : consult?.prescriptionId ? db.prescriptions.find((p) => p.id === consult.prescriptionId) : undefined
              const lab = e.kind === 'lab' ? db.labReports.find((l) => l.id === e.refId) : undefined
              const out = lab ? lab.tests.filter(isAbnormal).length : 0
              const highlighted = highlightId && (highlightId === e.refId || highlightId === `VIT-${e.refId}`)
              const title = e.kind === 'prescription' && rx ? rx.medications.map((m) => m.name).join(', ') || 'Prescription' : e.title
              const sub = e.kind === 'prescription' ? e.title.replace('Prescription ', '') : e.kind === 'lab' ? lab?.lab ?? '' : e.detail
              return (
                <li
                  key={e.id}
                  ref={(el) => {
                    refs.current[e.id] = el
                  }}
                >
                  <button
                    onClick={() => onOpen(e)}
                    className={cn(
                      'group relative grid w-full grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-4 rounded-xl px-2 py-2.5 text-left transition-colors duration-300 hover:bg-surface hover:shadow-hairline',
                      highlighted && 'bg-brand-50',
                    )}
                  >
                    <span className={cn('relative z-10 inline-flex size-7 items-center justify-center rounded-full', k.dot)}>
                      <k.Icon className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-medium text-ink">{title}</span>
                      {sub && <span className={cn('block truncate text-[12.5px] text-muted', e.kind === 'prescription' && 'font-mono text-[11.5px]')}>{sub}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {lab && (out > 0 ? <Chip tone="alert">{out} outside range</Chip> : <Chip tone="ok">In range</Chip>)}
                      {e.kind === 'consultation' && rx && (
                        <Chip tone="plain">
                          <Pill className="size-3" /> {rx.medications.length}
                        </Chip>
                      )}
                      {e.origin === 'cura' && <Chip tone="brand">Cura</Chip>}
                      <span className="tabular hidden w-[52px] text-right text-[12px] text-faint sm:inline">{formatDate(e.date, { year: undefined })}</span>
                      <ChevronRight className="size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink-2" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}

function Chip({ tone, children }: { tone: 'alert' | 'ok' | 'brand' | 'plain'; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'hidden items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium md:inline-flex',
        tone === 'alert' && 'bg-alert-bg text-alert',
        tone === 'ok' && 'bg-ok-bg text-ok',
        tone === 'brand' && 'bg-brand-50 text-brand-700',
        tone === 'plain' && 'bg-sunken text-ink-2',
      )}
    >
      {children}
    </span>
  )
}
