import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronRight, Mic, Search, Users } from 'lucide-react'
import { useDB, lastVisit } from '@/services/store'
import { DEMO_DOCTOR } from '@/data/seed'
import { PatientAvatar } from '@/components/PatientAvatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { StartDemoButton } from '@/components/GuidedDemo'
import { EmptyState } from '@/components/EmptyState'
import { QueueBoard } from '@/components/queue/QueueBoard'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatLongToday, formatShortDate, greeting, relativeDays } from '@/utils/dates'
import { consultationHref, STATUS_LABEL } from '@/utils/consultation'
import { cn } from '@/utils/cn'

export function OverviewPage() {
  useDocumentTitle('Overview')
  const db = useDB()
  const navigate = useNavigate()
  const [q, setQ] = useState('')

  const patientsByVisit = useMemo(
    () =>
      [...db.patients]
        .map((p) => ({ p, last: lastVisit(db, p.id) }))
        .sort((a, b) => (b.last ?? b.p.createdAt).localeCompare(a.last ?? a.p.createdAt)),
    [db],
  )
  const results = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return []
    return db.patients.filter((p) => [p.name, p.id, ...p.conditions].some((f) => f.toLowerCase().includes(s))).slice(0, 6)
  }, [q, db.patients])

  const consultations = [...db.consultations].sort((a, b) => b.date.localeCompare(a.date))
  const drafts = consultations.filter((c) => c.status !== 'completed')
  const monthStart = new Date()
  monthStart.setDate(1)
  monthStart.setHours(0, 0, 0, 0)
  const thisMonth = consultations.filter((c) => c.status === 'completed' && new Date(c.date) >= monthStart).length
  const approvedWithCura = db.prescriptions.filter((p) => p.status === 'approved' && db.consultations.find((c) => c.id === p.consultationId)?.origin === 'cura').length

  const metrics = [
    { label: 'Patients on record', value: db.patients.length },
    { label: 'Consultations this month', value: thisMonth },
    { label: 'Prescriptions approved with Cura', value: approvedWithCura },
    { label: 'Drafts awaiting review', value: drafts.length, tone: drafts.length ? 'warn' : undefined },
  ]

  const surname = DEMO_DOCTOR.name.split(' ').slice(-1)[0]

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-5">
        <div className="shrink-0">
          <p className="text-[13px] text-muted">{formatLongToday()}</p>
          <h1 className="display mt-0.5 text-[28px] sm:text-[32px]">
            {greeting()}, Dr. {surname}.
          </h1>
        </div>
        <div className="flex w-full flex-col gap-3 md:w-auto md:flex-1 md:flex-row md:items-center md:justify-end">
          {/* Search */}
          <div className="relative w-full md:max-w-[440px] md:flex-1">
            <label htmlFor="overview-search" className="sr-only">
              Search patients
            </label>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-faint" aria-hidden="true" />
            <input
              id="overview-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results[0]) navigate(`/app/patients/${results[0].id}`)
              }}
              placeholder="Search patients"
              className="h-11 w-full rounded-xl border border-line bg-surface pl-11 pr-4 text-[15px] shadow-soft placeholder:text-faint focus:border-brand-600 focus:outline-none focus:ring-3 focus:ring-brand-100"
              autoComplete="off"
            />
            {q.trim() && (
              <div className="absolute inset-x-0 top-[calc(100%+6px)] z-20 overflow-hidden rounded-xl border border-line bg-surface shadow-lift">
                {results.length ? (
                  results.map((p) => (
                    <Link key={p.id} to={`/app/patients/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-paper">
                      <PatientAvatar name={p.name} id={p.id} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-medium">{p.name}</div>
                        <div className="truncate text-[12.5px] text-muted">
                          <span className="font-mono">{p.id}</span> · {p.age} y · {p.conditions.join(', ') || 'No conditions recorded'}
                        </div>
                      </div>
                      <ChevronRight className="size-4 text-faint" />
                    </Link>
                  ))
                ) : (
                  <div className="px-4 py-4 text-[13.5px] text-muted">No patients match “{q}”.</div>
                )}
              </div>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <StartDemoButton size="md" />
            <Button onClick={() => navigate('/app/consultations/new')}>
              <Mic /> New Consultation
            </Button>
          </div>
        </div>
      </header>

      <QueueBoard />

      {/* Metrics */}
      <dl className="grid grid-cols-2 gap-y-6 rounded-xl border border-line bg-surface py-5 md:grid-cols-4">
        {metrics.map((m, i) => (
          <div key={m.label} className={cn('flex flex-col justify-between border-line px-6', i % 2 === 1 && 'border-l', i >= 2 && 'md:border-l')}>
            <dt className="text-[12.5px] text-muted">{m.label}</dt>
            <dd className={cn('tabular mt-1 text-[30px] font-semibold tracking-[-0.02em]', m.tone === 'warn' ? 'text-warn' : 'text-ink')}>{m.value}</dd>
          </div>
        ))}
      </dl>

      {drafts.length > 0 && (
        <Link
          to={consultationHref(drafts[0]!)}
          className="group flex items-center justify-between gap-4 rounded-xl border border-dashed border-warn-line bg-warn-bg px-5 py-4 transition-colors hover:bg-[#f8e9cc]"
        >
          <div className="text-[14px] text-warn">
            <span className="font-semibold">Continue where you left off.</span> {db.patients.find((p) => p.id === drafts[0]!.patientId)?.name}: {STATUS_LABEL[drafts[0]!.status].toLowerCase()}.
          </div>
          <ArrowRight className="size-4 text-warn transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">Recent patients</h2>
            <Link to="/app/patients" className="text-[13px] font-medium text-brand-700 hover:underline">
              All patients
            </Link>
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {patientsByVisit.slice(0, 5).map(({ p, last }) => (
              <li key={p.id}>
                <Link to={`/app/patients/${p.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-paper">
                  <PatientAvatar name={p.name} id={p.id} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-medium">{p.name}</div>
                    <div className="truncate text-[12.5px] text-muted">{p.conditions.slice(0, 2).join(' · ') || 'No conditions recorded'}</div>
                  </div>
                  <span className="text-[12.5px] text-muted">{last ? relativeDays(last) : 'New'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">Recent consultations</h2>
          </div>
          {consultations.length === 0 ? (
            <div className="rounded-xl border border-line bg-surface">
              <EmptyState icon={Users} title="No consultations yet" />
            </div>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
              {consultations.slice(0, 6).map((c) => {
                const p = db.patients.find((x) => x.id === c.patientId)
                return (
                  <li key={c.id}>
                    <Link to={c.status === 'completed' ? `/app/patients/${c.patientId}` : consultationHref(c)} className="flex items-start gap-4 px-4 py-3.5 transition-colors hover:bg-paper">
                      <div className="tabular w-12 shrink-0 pt-0.5 text-[12.5px] text-muted">{formatShortDate(c.date)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[14px] font-medium">{p?.name}</span>
                          {c.origin === 'cura' && c.status === 'completed' && (
                            <Badge tone="brand" size="sm">
                              Cura
                            </Badge>
                          )}
                          {c.status !== 'completed' && (
                            <Badge tone="draft" size="sm">
                              {STATUS_LABEL[c.status]}
                            </Badge>
                          )}
                        </div>
                        <div className="truncate text-[12.5px] text-ink-2">{c.chiefComplaint || 'Consultation in progress'}</div>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
