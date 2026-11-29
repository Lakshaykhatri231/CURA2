import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, FlaskConical, Pill, Stethoscope } from 'lucide-react'
import type { CuraDB, TimelineEvent } from '@/types'
import { Badge } from './ui/badge'
import { formatDate, formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'
import { formatLabValue, isAbnormal } from '@/utils/labs'

const KIND = {
  consultation: { Icon: Stethoscope, label: 'Consultation', dot: 'bg-brand text-paper' },
  prescription: { Icon: Pill, label: 'Prescription', dot: 'bg-surface text-brand-700 border border-brand-200' },
  lab: { Icon: FlaskConical, label: 'Lab report', dot: 'bg-surface text-info border border-[#c5d5e6]' },
  vitals: { Icon: Stethoscope, label: 'Vitals', dot: 'bg-surface text-muted border border-line' },
} as const

function monthKey(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
}

export function ClinicalTimeline({ events, db, highlightId }: { events: TimelineEvent[]; db: CuraDB; highlightId?: string | null }) {
  const refs = useRef<Record<string, HTMLLIElement | null>>({})

  useEffect(() => {
    if (!highlightId) return
    const match = events.find((e) => e.refId === highlightId || e.refId === highlightId.replace(/^VIT-/, ''))
    const el = match && refs.current[match.id]
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [highlightId, events])

  const groups: [string, TimelineEvent[]][] = []
  for (const e of events) {
    const k = monthKey(e.date)
    const g = groups.find(([m]) => m === k)
    if (g) g[1].push(e)
    else groups.push([k, [e]])
  }

  return (
    <div className="space-y-6">
      {groups.map(([month, items]) => (
        <section key={month}>
          <h3 className="eyebrow mb-3">{month}</h3>
          <ol className="relative">
            <span className="absolute bottom-2 left-[13px] top-2 w-px bg-line" aria-hidden="true" />
            {items.map((e) => {
              const k = KIND[e.kind]
              const consult = e.kind === 'consultation' ? db.consultations.find((c) => c.id === e.refId) : undefined
              const lab = e.kind === 'lab' ? db.labReports.find((l) => l.id === e.refId) : undefined
              const highlighted = highlightId && (highlightId === e.refId || highlightId === `VIT-${e.refId}`)
              return (
                <li
                  key={e.id}
                  ref={(el) => {
                    refs.current[e.id] = el
                  }}
                  className={cn('relative flex gap-4 rounded-lg py-2.5 pl-0 pr-2 transition-colors duration-700', highlighted && 'bg-brand-50')}
                >
                  <span className={cn('relative z-10 mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full', k.dot)}>
                    <k.Icon className="size-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[12px] font-medium text-muted">{k.label}</span>
                      <span className="tabular text-[12px] text-faint">
                        {formatDate(e.date, { year: undefined })} · {formatTime(e.date)}
                      </span>
                      {e.origin === 'cura' && (
                        <Badge tone="brand" size="sm">
                          Documented with Cura
                        </Badge>
                      )}
                    </div>
                    <div className="mt-0.5 text-[14px] font-medium leading-snug text-ink">{e.title}</div>
                    <div className="mt-0.5 text-[13px] leading-snug text-ink-2">{e.detail}</div>
                    {consult?.summary && <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{consult.summary}</p>}
                    {lab && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {lab.tests.map((t) => {
                          const out = isAbnormal(t)
                          return (
                            <span key={t.name} className={cn('tabular rounded-[5px] border px-1.5 py-0.5 text-[11.5px]', out ? 'border-alert-line bg-alert-bg text-alert' : t.qualitative ? 'border-brand-200 bg-ok-bg text-ok' : 'border-line bg-paper text-ink-2')}>
                              {t.name} <span className="font-semibold">{formatLabValue(t)}</span>
                            </span>
                          )
                        })}
                      </div>
                    )}
                    {e.kind === 'prescription' && (
                      <Link to={`/app/prescriptions/${e.refId}`} className="mt-1.5 inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-700 hover:underline">
                        View prescription <ArrowUpRight className="size-3" />
                      </Link>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}
